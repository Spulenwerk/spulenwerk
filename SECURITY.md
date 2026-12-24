# Security

## Reporting a vulnerability

Please report it privately: on the **Security** tab of this repository, choose **Report a vulnerability**. Do not open a public issue.

Describe what is possible and how to reproduce it. This is a spare-time project, so an answer can take a few days.

Only the latest release gets fixes.

## What Spulenwerk protects, and what it does not

- Every page needs the password, except the health check at `/gesund`. Passwords are stored as scrypt hashes and session keys as SHA-256 hashes. Repeated failed sign-ins are slowed down.
- The connection to the printer is encrypted. Spulenwerk checks the printer's certificate and serial number.
- The connection to your browser is plain HTTP. Use Spulenwerk in your home network, through a VPN or behind a reverse proxy with HTTPS. Do not forward the port to the internet.
- The printer's access code, a notification address and an OpenAI key are stored unencrypted in the data folder, because Spulenwerk needs them. Anyone who can read this folder can use them.
- Until you finish the setup, anyone in your network can do it. Set your password right after installing.
