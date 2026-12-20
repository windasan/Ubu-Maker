# Ubu Team project instructions

- This checkout is for development. Keep local binding names and do not link it to the production Sites project.
- All Ubu Team automations, including future scheduled tasks, must run through Google Apps Script owned and deployed by ubu.maker@gmail.com. Do not create ChatGPT scheduled tasks or Cloudflare cron triggers for this project.
- Presensi exception, explicitly requested by the user: attendance Apps Script is owned and deployed by cyborged30s@gmail.com, using separate attendance credentials. Recovery email rules below remain unchanged.
- HR verification email exception, explicitly requested by the user: employee verification emails are sent through Apps Script owned and deployed by cyborged30s@gmail.com, using separate HR email credentials. Recovery sender and CC rules remain unchanged.
- Recovery emails go only to the member's registered email, with CC ubuvilla.hrd@gmail.com and ubu.maker@gmail.com, from ubu.maker@gmail.com.
- Generate eight-character recovery passwords using familiar UVI/positive words plus preferred number sequences, retaining uppercase, lowercase and digits.
- Keep reset tokens and passwords out of logs, API responses and query strings. Email recovery must prove possession using a short-lived one-time token before changing the account password.
- Never claim Apps Script is active until deployment and a real delivery test are verified.
