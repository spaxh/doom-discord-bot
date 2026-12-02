/*
 * doomgeneric_discord.c - headless doomgeneric backend for the bot.
 *
 * The Doom engine runs natively (compiled C) and is driven by a simple
 * protocol over pipes:
 *
 *   stdin  (text, one command per line)
 *     STEP <tics> <interval> <keys>      holds <keys> for <tics> tics
 *                                        (35 tics = 1 s) and captures a frame
 *                                        every <interval> tics.
 *                                        <keys> = comma-separated list of
 *                                        numeric key codes, or "-".
 *     TYPE <tics> <text>                 types <text> (cheats, save names)
 *     QUIT                               exits the process.
 *
 *   stdout (binary, one response per command)
 *     "DGFR" u32 nframes u16 width u16 height
 *     then, for each frame: u16 duration_ms, 768-byte RGB palette,
 *                           width*height color indices (8 bits).
 *
 * The original stdout is reserved for the protocol; any printf() from the
 * engine is redirected to stderr.
 *
 * Time is a virtual clock: the game only advances when the bot sends a
 * command, so each session is deterministic and uses no CPU while idle.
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
/* Virtual clock                                                          */
/* ---------------------------------------------------------------------- */

/* Starts at 1: i_timer.c treats basetime == 0 as "not initialized". */
static uint32_t s_ClockMs = 1;

void DG_SleepMs(uint32_t ms)
{
    s_ClockMs += ms;
}

/*
 * Every clock read costs 1 virtual ms. This guarantees progress in the
 * engine's busy-wait loops that never call I_Sleep (e.g. the screen "melt"
 * transition in D_Display) without changing the length of a tic, since the
 * game logic is discrete in steps of 1/35 s.
 */
uint32_t DG_GetTicksMs(void)
{
    return s_ClockMs++;
}

/* ---------------------------------------------------------------------- */
/* Keyboard                                                               */
/* ---------------------------------------------------------------------- */

static uint16_t s_KeyQueue[KEYQUEUE_SIZE];
static unsigned s_KeyRead = 0;
static unsigned s_KeyWrite = 0;

static void PushKey(int pressed, unsigned char key)
{
    unsigned next = (s_KeyWrite + 1) % KEYQUEUE_SIZE;

    if (next == s_KeyRead)
    {
        return; /* queue full: drop (should never happen in practice) */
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
/* Video and frame capture                                                */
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
static frame_t s_LastFrame; /* last frame drawn, always up to date */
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
        fprintf(stderr, "doom-discord: out of memory for frames\n");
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
/* Protocol                                                               */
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

    /* The last frame sent is always the current screen. */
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
                --s_FrameCount; /* replace the last captured one */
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

/* Runs the engine until the virtual clock advances <tics> tics. */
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

    /* Split the protocol channel from the engine's text output. */
    proto_fd = dup(STDOUT_FILENO);
    if (proto_fd < 0 || dup2(STDERR_FILENO, STDOUT_FILENO) < 0)
    {
        fprintf(stderr, "doom-discord: failed to set up stdout: %s\n",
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

    /* Initial response: state after startup (title screen). */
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
            fprintf(stderr, "doom-discord: unknown command: %s\n", cmd);
            /* Keep the protocol in sync: reply with the current frame. */
            BeginCapture(1);
            EndCapture();
        }
    }

    return 0;
}
