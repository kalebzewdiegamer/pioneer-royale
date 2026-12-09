# Pioneer Royale (team only)

## Try it on your computer
Install Node.js 18 or newer, open a terminal in this folder, then:

    Mac/Linux:           TEAM_PASSWORD='pick-a-long-one' npm start
    Windows PowerShell:  $env:TEAM_PASSWORD='pick-a-long-one'; npm start

Open http://localhost:3000. The browser asks for a name and password: any name, your team password.

## Put it online
Use any host that runs a Node app with HTTPS.
1. Upload this folder. If the host deploys from GitHub, make the repository PRIVATE (it holds photos and songs).
2. Start command: `npm start`
3. Add an environment variable `TEAM_PASSWORD`.
4. Run exactly ONE instance.
5. Send teammates the https address and the password.

## Matchmaking
Two players tap MATCHMAKING and are paired. One player's phone runs the match,
so both should keep the game open on screen until it ends.
