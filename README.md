
  # IT Helpdesk Dashboard UI

  This is a code bundle for IT Helpdesk Dashboard UI. The original project is available at https://www.figma.com/design/b2QKWwfbIDtAU0kN2ubxIU/IT-Helpdesk-Dashboard-UI.

  ## Running the code

  Run `npm i` to install the dependencies.

  Run `npm run dev` to start the development server.

  ## Deployment on Render

  This project is now configured to deploy as a single Render web service.
  The backend will serve the built frontend automatically from `dist`.

  - Service type: `web_service`
  - Root: `.`
  - Build command: `npm install && npm run build`
  - Start command: `npm start`

  - Backend env vars:
    - `MONGODB_URI`
    - `MONGODB_DATABASE`
    - `JWT_SECRET`
    - `ALLOWED_ORIGINS`
    - `UPLOAD_DIR`
    - `DEFAULT_MASTER_EMAIL`
    - `PORT` (optional; Render supplies one automatically)

  - Frontend env vars:
    - `VITE_API_URL` (optional; default is `/api` for same-origin deployment)

  - Notes:
    - Do not store `server/.env` or `.env` in version control.
    - Render file storage is ephemeral, so local upload files will not persist across deploys.
  