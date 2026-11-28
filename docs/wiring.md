# Wiring

The board replaces the old PLC's job of switching the valve relays. It does
not replace any power wiring, and it never touches heating.

## Safety layer (stays hardwired, independent of the board)

| Function | How |
| --- | --- |
| Emergency stop | E-stop breaks the 220 V feed to the board's relay commons (C terminals). Board crash or not, every valve drops. |
| Heating control | Selec TC513 #1 drives SSR1 + SSR2 directly. |
| Over-temperature | Selec TC513 #2 on its own PT100 opens the KM3 coil circuit at 175 °C. |
| Oil pump interlock | Existing KM2 auxiliary contact in the KM3 coil circuit. |
| Fallback | AUTO / MANUAL selector: AUTO feeds the J coils from the board, MANUAL from the hand switch board. |

## Outputs (relays R1–R8)

Each relay switches **220 V AC to an existing relay coil**, never a valve directly.
Wire the common (C) of R1–R4 and R6 from the E-stopped 220 V feed, and the
normally open (NO) contact to the coil terminal shown.

| Board relay | Drives | Notes |
| --- | --- | --- |
| R1 | J1 coil, upper vacuum | 220 V AC |
| R2 | J2 coil, upper vent (puff) | 220 V AC |
| R3 | J3 coil, lower vacuum (big baffle valve via GDC-J box) | 220 V AC |
| R4 | J4 coil, lower vent | 220 V AC |
| R5 | ZJ2 coil, vacuum latch | **24 V DC coil**: C to +24 V, NO to ZJ2 +. Never 220 V. |
| R6 | Buzzer or tower lamp | 220 V AC or 24 V, to suit the device |
| R7, R8 | Spare | |

**Before connecting:** at J1, J2, J3, J4 and ZJ2, lift the wire that comes from
the old PLC, label it and tape it. ZJ2 is fed by an EM223 transistor output that
would be destroyed by a backfeed.

## Inputs (DI1–DI8)

Each input is active when its contact is closed. Wire them as **dry contacts**
following the "passive input" diagram on the Waveshare wiki for this board, and
check each one on the web page (the DI entities change state) before relying on it.

| Input | Device | Contact |
| --- | --- | --- |
| DI1 | START push button | NO |
| DI2 | STOP push button | **NC** (open = stop, so a broken wire also stops) |
| DI3 | Lid-closed limit switch (to be fitted) | NO, closed when lid is down |
| DI4 | Lower vaccometer switch output | Closes at about −90 kPa. Check NPN/PNP; use a small interposing relay if needed |
| DI5 | Vacuum pump contactor auxiliary contact | NO, closed when pump runs |
| DI6–DI8 | Spare | |

After wiring each of DI2–DI5, turn on its matching **Config** switch on the web
page. Until then the firmware ignores that input.

## Power

Feed the board 24 V DC from a DIN-rail power supply on its 7–36 V terminal.
