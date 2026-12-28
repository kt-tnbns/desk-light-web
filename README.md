# Desk light web

A web page that controls a desk light and a monitor light bar through an ESP32. The page shows a live 3D model of the desk, and a small nginx container passes its commands to the board.

**[Try the live demo](https://kt-tnbns.github.io/desk-light-web/)**. The demo runs on sample data in your browser and is not connected to any real lights.

[![The control page: a 3D desk with its lights on, next to the light switches](docs/desktop.png)](https://kt-tnbns.github.io/desk-light-web/)

| Desk time by week, month, or year | On a phone |
|---|---|
| ![Horizontal bars showing the hours spent at the desk each week](docs/history.png) | <img src="docs/mobile.png" alt="The same page on a phone" width="260"> |

## Features

- Switch each light, or both, from the page or by tapping the light in the 3D scene.
- Set the brightness and colour of the light bar.
- Turn the lights on when you sit down and off when you leave, using a distance sensor.
- Limit automatic control to certain hours and days, or pause it.
- Set a sleep timer and break reminders.
- See your desk time and download it as CSV.
- Switch between English and Thai.

## How it works

```mermaid
flowchart LR
  Phone["Phone or computer"] -->|"home Wi-Fi or VPN"| Pi["This container"]
  Pi -->|"/api/"| Board["ESP32"]
  Sensor["Distance sensor"] --> Board
  Board -->|"433 MHz"| Desk["Desk light"]
  Board -->|"2.4 GHz"| Bar["Light bar"]
```

The ESP32 makes every decision and stores the settings and history. If this container stops, automatic control keeps working.

**The ESP32 firmware is not in this repository.** To use this page with your own hardware, your board must provide the [board API](#board-api).

## Run it

> [!WARNING]
> This page has no login. Anyone who can open it can control the lights. Keep it on your home network or behind a VPN such as Tailscale, and do not give it a public domain.

You need Docker with Compose, on a machine that can reach the board.

1. Clone the repository:

   ```sh
   git clone https://github.com/kt-tnbns/desk-light-web.git
   cd desk-light-web
   ```

2. Start the container with the IP address of your board:

   ```sh
   BOARD=192.168.1.70 docker compose up -d --build
   ```

3. Open `http://<your-server>:8088`.

To deploy with Coolify, choose the **Docker Compose** build pack, set the compose location to `/docker-compose.yml`, and leave **Domains** empty.

| Variable | Default | Meaning |
|---|---|---|
| `BOARD` | `192.168.1.70` | The IP address of the ESP32. Reserve it in your router so that it does not change. |
| `PORT` | `8088` | The port that the page uses on your server. |

## Board API

POST requests send form data and must include the header `X-Desk: 1`. Errors return status 400 with a plain text message.

| Request | Fields | Response |
|---|---|---|
| `GET /api/state` | | Sensor, lights, settings, last 7 days, and recent events |
| `GET /api/history` | | `{"first": 20810, "s": [41263, ...]}`: the first day, counted from 1970-01-01, then the seconds at the desk for each day |
| `POST /api/do` | `cmd`, `v` | Runs a command such as `desk`, `bar`, `all`, `bright`, `temp`, `pause`, or `sleep`, then returns the state |
| `POST /api/settings` | Any of `near`, `far`, `sit`, `leave`, `remind`, `auto`, `auto_desk`, `auto_bar`, `sched`, `start`, `end`, `days` | Saves the settings, then returns the state |
| `POST /api/scan` | | `{"scanning": 1}`, then `{"list": [...]}` with the nearby Wi-Fi networks |
| `POST /api/wifi` | `ssid`, `pass` | Joins a Wi-Fi network |

[`demo/mock.js`](demo/mock.js) is a working example of the state and history responses.

## Change the page

The page has no build step and no dependencies.

- `public/index.html` holds the page, its styles, and its text in both languages.
- `public/scene.js` draws the 3D desk with WebGL.
- `nginx.conf.template` serves the page and passes `/api/` to the board.

To work without a board, build the demo and open <http://localhost:8000>:

```sh
./demo/build.sh
python3 -m http.server -d _site
```

Each push to `main` that changes `public/` or `demo/` publishes the demo again.

## Credits

The typeface is [Anuphan](https://github.com/cadsondemak/Anuphan), used under the [SIL Open Font License](public/Anuphan-OFL.txt).
