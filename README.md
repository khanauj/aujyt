# YouTube Watch Together (simple)

A minimal demo that lets multiple users join a room, load a YouTube video, and synchronize play/pause/seek events with a live chat using Socket.io.

## How to run

1. Extract the ZIP.
2. In the project folder run:
   ```bash
   npm install
   npm run dev
   ```
3. Open http://localhost:3000 in multiple browser windows (or share with friends). Enter the same Room ID to join the same session.

## Notes & Limitations

- This is a demo-level implementation (no authentication, no persistence).
- Sync relies on clients cooperating; network latency may cause small desyncs.
- YouTube IFrame API is used — embedding some videos may be subject to restrictions.
- If you want a production-ready app, we can add rooms, persistence, optional video host control, and improved sync logic.
