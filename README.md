# Laminator controller

ESPHome firmware that runs the vacuum lamination cycle on a solar module
laminator, replacing the failed Siemens S7-200 PLC and Pro-face HMI.

- **Board:** Waveshare ESP32-S3-ETH-8DI-8RO (or the -POE- version)
- **Drives:** the existing J1–J4 and ZJ2 relay coils (valves) and a buzzer
- **Does not touch heating.** Heating and over-temperature are on two Selec TC513 controllers.

## The cycle

| Step | Default time | Valves on |
| --- | --- | --- |
| 1. Vacuumize | 6 min | J1 upper vacuum, J3 lower vacuum, ZJ2 |
| 2. Puff | 40 s | J2 upper vent, J3, ZJ2 |
| 3. Lamination | 10 min | J3, ZJ2 (upper chamber holds its pressure) |
| 4. Lower vent | 20 s | J4 lower vent |
| 5. End signal | 3 s | R6 buzzer, then idle |

With the lower vaccometer wired, J3 stops pumping at its setpoint (about −90 kPa)
and starts again if vacuum is lost, as the old PLC did. If the setpoint is never
reached during step 1, the cycle stops instead of laminating with trapped air.

All times are editable on the web page and remembered after power loss.

## Operator HMI

Open `http://laminator.local` (or the board's IP address) on a phone or a
wall-mounted tablet on the same network. The page (`firmware/hmi.js`) is
compiled into the firmware and needs no internet.

- **Status bar:** current step, large countdown, messages; the colour shows the state.
- **Cycle:** the four steps with their times and a progress bar.
- **START / STOP / VENT:** START is disabled, with the reason shown, until the
  start conditions are met. VENT asks for confirmation.
- **Machine:** valves light up when on (blue vacuum, amber vent).
- **Inputs:** a lamp for each DI; inputs not in use are dimmed.
- **Settings:** hold the lock button for 2 s to edit times; locks again after
  2 minutes and cannot be changed while a cycle runs.
- **Maintenance:** single valves by hand, only while idle, with interlocks.

If the connection drops, a red banner appears and all buttons are disabled.

STOP (button or web) closes every valve and leaves the chambers as they are.
Vent with VENT when it is safe.

## Flashing the board

1. Install ESPHome on a PC: `pip install esphome` (or use ESPHome Device Builder).
2. Copy `firmware/secrets.example.yaml` to `firmware/secrets.yaml` and fill it in.
   `secrets.yaml` is git-ignored. **Never commit it: this repository is public.**
3. Connect the board by USB-C and run:
   `esphome run firmware/laminator.yaml`
4. Later updates go over Wi-Fi with the same command.

## Telegram alerts

The board sends a Telegram message when a cycle completes, when a cycle is
stopped (STOP button, pump stopped, lid opened, lower vacuum not reached), and
once after every power-up. Valves are always put in their safe state *before*
a message is sent, so a slow network can never hold a valve open.

Setup (one time):

1. In Telegram, open **@BotFather**, send `/newbot`, pick a name. Copy the token.
2. Open your new bot and press **Start** (or add it to a group and send any message there).
3. In a browser open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy the
   `"chat":{"id": ...}` number (group IDs start with `-`).
4. In `firmware/secrets.yaml` set:
   ```yaml
   telegram_url: "https://api.telegram.org/bot<TOKEN>/sendMessage"
   telegram_chat_id: "<CHAT ID>"
   ```
5. Flash, then press **Send Telegram test** (ESPHome API / Settings).
   Alerts can be switched off with **Config: Telegram alerts**.

Never commit `secrets.yaml` - the repository is public.

## Commissioning

Do these in order. Full details are in the design document.

1. **Bench:** power the board on 24 V with lamps on R1–R6. Run a cycle with short
   times (10 s each) and check the lamp pattern matches the table above.
2. **Inputs:** wire each input, watch it change on the web page, then enable its
   Config switch.
3. **Machine, valves only:** lid closed, heating off, PLC wires lifted from the
   J / ZJ2 coils. Use Maintenance mode to check each valve, then run a cycle
   with no module.
4. **Production:** a full cycle with a test module at 135 °C.

See [docs/wiring.md](docs/wiring.md) for the I/O list and wiring rules.

## Status

The configuration passes ESPHome validation (`esphome config`). It has not yet
been compiled or run on hardware: test it on the bench first.
