/*
 * doomgeneric_discord.c - backend "headless" do doomgeneric para o bot.
 *
 * O motor do Doom roda nativamente (C compilado) e é controlado por um
 * protocolo simples via pipes:
 *
 *   stdin  (texto, uma linha por comando)
 *     STEP <tics> <intervalo> <teclas>   segura <teclas> por <tics> tics
 *                                        (35 tics = 1s) e captura um frame
 *                                        a cada <intervalo> tics.
 *                                        <teclas> = lista separada por vírgula
 *                                        de códigos numéricos, ou "-".
 *     TYPE <tics> <texto>                digita <texto> (cheats, nomes de save)
 *     QUIT                               encerra o processo.
 *
 *   stdout (binário, uma resposta por comando)
 *     "DGFR" u32 nframes u16 largura u16 altura
 *     e para cada frame: u16 duração_ms, 768 bytes de paleta RGB,
 *                        largura*altura índices de cor (8 bits).
 *
 * O stdout original é reservado para o protocolo; qualquer printf() do
 * motor é redirecionado para stderr.
 *
 * O tempo é um relógio virtual: o jogo só avança quando o bot manda um
 * comando, então cada sessão é determinística e não gasta CPU parada.
 */

#include "doomgeneric.h"
#include "doomkeys.h"
#include "i_video.h"

#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#define TICRATE_HZ 35
#define MAX_FRAMES 128
#define MAX_HELD 16
#define KEYQUEUE_SIZE 256

#define FRAME_PIXELS (DOOMGENERIC_RESX * DOOMGENERIC_RESY)

/* ---------------------------------------------------------------------- */
/* Relógio virtual                                                        */
/* ---------------------------------------------------------------------- */

/* Começa em 1: i_timer.c trata basetime == 0 como "não inicializado". */
static uint32_t s_ClockMs = 1;

void DG_SleepMs(uint32_t ms)
{
    s_ClockMs += ms;
}

/*
 * Cada leitura do relógio custa 1 ms virtual. Isso garante progresso nos
 * laços de espera ativa do motor que não chamam I_Sleep (ex.: o efeito
 * "melt" de transição de tela em D_Display), sem alterar a duração dos
 * tics, já que a lógica do jogo é discreta em 1/35 s.
 */
uint32_t DG_GetTicksMs(void)
{
    return s_ClockMs++;
}

/* ---------------------------------------------------------------------- */
/* Teclado                                                                */
/* ---------------------------------------------------------------------- */

static uint16_t s_KeyQueue[KEYQUEUE_SIZE];
static unsigned s_KeyRead = 0;
static unsigned s_KeyWrite = 0;

static void PushKey(int pressed, unsigned char key)
{
    unsigned next = (s_KeyWrite + 1) % KEYQUEUE_SIZE;

    if (next == s_KeyRead)
    {
        return; /* fila cheia: descarta (nunca deve acontecer na prática) */
    }

    s_KeyQueue[s_KeyWrite] = (uint16_t)((pressed ? 1 : 0) << 8 | key);
    s_KeyWrite = next;
}

int DG_GetKey(int *pressed, unsigned char *key)
{
    if (s_KeyRead == s_KeyWrite)
    {
        return 0;
    }

    uint16_t data = s_KeyQueue[s_KeyRead];
    s_KeyRead = (s_KeyRead + 1) % KEYQUEUE_SIZE;

    *pressed = data >> 8;
    *key = data & 0xff;
    return 1;
}

/* ---------------------------------------------------------------------- */
/* Vídeo e captura de frames                                              */
/* ---------------------------------------------------------------------- */

typedef struct
{
    uint32_t time_ms;
    uint8_t palette[768];
    uint8_t pixels[FRAME_PIXELS];
} frame_t;

static frame_t *s_Frames = NULL;
static int s_FrameCount = 0;
static int s_Capturing = 0;
static uint32_t s_CaptureIntervalMs = 0;
static uint32_t s_NextCaptureMs = 0;
static frame_t s_LastFrame; /* último frame desenhado, sempre atualizado */
static int s_HaveLastFrame = 0;

static void CopyCurrentFrame(frame_t *dst)
{
    int i;

    dst->time_ms = s_ClockMs;

    for (i = 0; i < 256; ++i)
    {
        dst->palette[i * 3 + 0] = colors[i].r;
        dst->palette[i * 3 + 1] = colors[i].g;
        dst->palette[i * 3 + 2] = colors[i].b;
    }

    memcpy(dst->pixels, DG_ScreenBuffer, FRAME_PIXELS);
}

void DG_Init(void)
{
    s_Frames = calloc(MAX_FRAMES, sizeof(frame_t));

    if (s_Frames == NULL)
    {
        fprintf(stderr, "doom-discord: sem memória para frames\n");
        exit(1);
    }
}

void DG_DrawFrame(void)
{
    CopyCurrentFrame(&s_LastFrame);
    s_HaveLastFrame = 1;

    if (!s_Capturing || s_FrameCount >= MAX_FRAMES)
    {
        return;
    }

    if (s_FrameCount > 0 && s_ClockMs < s_NextCaptureMs)
    {
        return;
    }

    s_Frames[s_FrameCount++] = s_LastFrame;
    s_NextCaptureMs = s_ClockMs + s_CaptureIntervalMs;
}

void DG_SetWindowTitle(const char *title)
{
    (void)title;
}

/* ---------------------------------------------------------------------- */
/* Protocolo                                                              */
/* ---------------------------------------------------------------------- */

static FILE *s_Proto = NULL;

static void WriteU16(uint16_t v)
{
    uint8_t b[2] = { v & 0xff, v >> 8 };
    fwrite(b, 1, 2, s_Proto);
}

static void WriteU32(uint32_t v)
{
    uint8_t b[4] = { v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, v >> 24 };
    fwrite(b, 1, 4, s_Proto);
}

static void SendFrames(uint32_t end_ms)
{
    int i;

    /* O último frame enviado é sempre o estado atual da tela. */
    if (s_HaveLastFrame)
    {
        if (s_FrameCount == 0)
        {
            s_Frames[s_FrameCount++] = s_LastFrame;
        }
        else if (s_LastFrame.time_ms > s_Frames[s_FrameCount - 1].time_ms)
        {
            if (s_FrameCount == MAX_FRAMES)
            {
                --s_FrameCount; /* substitui o último capturado */
            }
            s_Frames[s_FrameCount++] = s_LastFrame;
        }
    }

    fwrite("DGFR", 1, 4, s_Proto);
    WriteU32((uint32_t)s_FrameCount);
    WriteU16(DOOMGENERIC_RESX);
    WriteU16(DOOMGENERIC_RESY);

    for (i = 0; i < s_FrameCount; ++i)
    {
        uint32_t next = (i + 1 < s_FrameCount) ? s_Frames[i + 1].time_ms
                                                : end_ms;
        uint32_t dur = next > s_Frames[i].time_ms ? next - s_Frames[i].time_ms
                                                  : 0;
        if (dur > 0xffff)
        {
            dur = 0xffff;
        }

        WriteU16((uint16_t)dur);
        fwrite(s_Frames[i].palette, 1, 768, s_Proto);
        fwrite(s_Frames[i].pixels, 1, FRAME_PIXELS, s_Proto);
    }

    fflush(s_Proto);
    s_FrameCount = 0;
}

static uint32_t TicsToMs(int tics)
{
    return (uint32_t)(((uint64_t)tics * 1000 + TICRATE_HZ - 1) / TICRATE_HZ);
}

/* Roda o motor até o relógio virtual avançar <tics> tics. */
static void RunTics(int tics)
{
    uint32_t target = s_ClockMs + TicsToMs(tics);

    while ((int32_t)(target - s_ClockMs) > 0)
    {
        doomgeneric_Tick();
    }
}

static void BeginCapture(int interval_tics)
{
    s_FrameCount = 0;
    s_Capturing = 1;
    s_CaptureIntervalMs = TicsToMs(interval_tics > 0 ? interval_tics : 1);
    s_NextCaptureMs = s_ClockMs;
}

static void EndCapture(void)
{
    s_Capturing = 0;
    SendFrames(s_ClockMs);
}

static int ParseKeys(char *list, unsigned char *keys)
{
    int n = 0;
    char *tok;
    char *save = NULL;

    if (list == NULL || strcmp(list, "-") == 0)
    {
        return 0;
    }

    for (tok = strtok_r(list, ",", &save);
         tok != NULL && n < MAX_HELD;
         tok = strtok_r(NULL, ",", &save))
    {
        long code = strtol(tok, NULL, 10);

        if (code > 0 && code < 256)
        {
            keys[n++] = (unsigned char)code;
        }
    }

    return n;
}

static int ClampTics(long tics)
{
    if (tics < 1)
    {
        return 1;
    }
    if (tics > TICRATE_HZ * 10)
    {
        return TICRATE_HZ * 10;
    }
    return (int)tics;
}

static void CmdStep(char *args)
{
    unsigned char keys[MAX_HELD];
    char *save = NULL;
    char *s_tics = strtok_r(args, " ", &save);
    char *s_interval = strtok_r(NULL, " ", &save);
    char *s_keys = strtok_r(NULL, " ", &save);
    int tics = ClampTics(s_tics ? strtol(s_tics, NULL, 10) : 1);
    int interval = s_interval ? (int)strtol(s_interval, NULL, 10) : 1;
    int nkeys = ParseKeys(s_keys, keys);
    int i;

    for (i = 0; i < nkeys; ++i)
    {
        PushKey(1, keys[i]);
    }

    BeginCapture(interval);
    RunTics(tics);

    for (i = 0; i < nkeys; ++i)
    {
        PushKey(0, keys[i]);
    }

    EndCapture();
}

static void CmdType(char *args)
{
    char *save = NULL;
    char *s_tics = strtok_r(args, " ", &save);
    char *text = strtok_r(NULL, "", &save);
    int tics = ClampTics(s_tics ? strtol(s_tics, NULL, 10) : 1);
    const char *p;

    if (text != NULL)
    {
        for (p = text; *p != '\0'; ++p)
        {
            unsigned char c = (unsigned char)*p;

            if (c >= 'A' && c <= 'Z')
            {
                c = (unsigned char)(c - 'A' + 'a');
            }
            if (c < 32 || c > 126)
            {
                continue;
            }

            PushKey(1, c);
            PushKey(0, c);
        }
    }

    BeginCapture(tics);
    RunTics(tics);
    EndCapture();
}

int main(int argc, char **argv)
{
    char line[1024];
    int proto_fd;

    /* Separa o canal do protocolo da saída de texto do motor. */
    proto_fd = dup(STDOUT_FILENO);
    if (proto_fd < 0 || dup2(STDERR_FILENO, STDOUT_FILENO) < 0)
    {
        fprintf(stderr, "doom-discord: falha ao preparar stdout: %s\n",
                strerror(errno));
        return 1;
    }

    s_Proto = fdopen(proto_fd, "wb");
    if (s_Proto == NULL)
    {
        return 1;
    }
    setvbuf(stdout, NULL, _IOLBF, 0);

    doomgeneric_Create(argc, argv);

    /* Resposta inicial: estado após a inicialização (tela título). */
    BeginCapture(1);
    RunTics(1);
    EndCapture();

    while (fgets(line, sizeof(line), stdin) != NULL)
    {
        char *save = NULL;
        char *cmd;
        char *rest;

        line[strcspn(line, "\r\n")] = '\0';

        cmd = strtok_r(line, " ", &save);
        rest = strtok_r(NULL, "", &save);

        if (cmd == NULL)
        {
            continue;
        }

        if (strcmp(cmd, "STEP") == 0)
        {
            CmdStep(rest ? rest : "");
        }
        else if (strcmp(cmd, "TYPE") == 0)
        {
            CmdType(rest ? rest : "");
        }
        else if (strcmp(cmd, "QUIT") == 0)
        {
            break;
        }
        else
        {
            fprintf(stderr, "doom-discord: comando desconhecido: %s\n", cmd);
            /* Mantém o protocolo sincronizado: responde com o frame atual. */
            BeginCapture(1);
            EndCapture();
        }
    }

    return 0;
}
