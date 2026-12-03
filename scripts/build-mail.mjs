import { compile } from 'sass';
import { writeFile } from 'node:fs/promises';
const css=compile('src/server/mail/email.scss',{style:'compressed'}).css;
await writeFile('src/server/mail/email-style.ts',`// Generated from email.scss by scripts/build-mail.mjs.\nexport const emailStyle = ${JSON.stringify(css)};\n`);
