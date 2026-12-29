import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';

// A Gmail account with an app password sends to anyone, up to 500 people a day, without a domain of our own.
export const { MAIL_USER = '' } = process.env;
const { MAIL_PASSWORD, MAIL_SERVER = 'smtps://smtp.gmail.com' } = process.env;

/** Without an account to send from, nobody has to confirm an address and nobody can reset a password by email. */
export const canMail = Boolean(MAIL_USER && MAIL_PASSWORD);

const post = nodemailer.createTransport({
  url: MAIL_SERVER,
  auth: { user: MAIL_USER, pass: MAIL_PASSWORD ?? '' },
});

/** The server does not know which language someone reads, so every mail says it in both. */
const LETTERS = {
  confirm: {
    subject: 'Confirm your email for Dawnhaul',
    sign: 'Confirm your email · أكّد بريدك الإلكتروني',
    english: 'Open this link within an hour to confirm your address and sign in:',
    arabic: 'افتح هذا الرابط خلال ساعة لتأكيد بريدك وتسجيل الدخول:',
    button: ['Confirm my email', 'تأكيد بريدي'],
  },
  reset: {
    subject: 'A new password for Dawnhaul',
    sign: 'Choose a new password · اختر كلمة مرور جديدة',
    english: 'Open this link within an hour to choose a new password:',
    arabic: 'افتح هذا الرابط خلال ساعة لاختيار كلمة مرور جديدة:',
    button: ['Choose a password', 'اختيار كلمة المرور'],
  },
} as const;

const NOT_YOU = 'If this was not you, delete this email. Nothing changes.';
const NOT_YOU_AR = 'إن لم تطلب ذلك فاحذف هذه الرسالة، ولن يتغير شيء.';

/**
 * Mail apps read tables and inline styles only. The title is part of the picture, so it has our font everywhere;
 * the other text has it where a mail app loads fonts, such as Apple Mail. Colors are those of tokens.css.
 */
function page(letter: keyof typeof LETTERS, link: string) {
  const { subject, sign, english, arabic, button } = LETTERS[letter];
  const href = link.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const font = "font-family:Overpass,'Readex Pro','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const text = `margin:0 0 8px;${font};font-size:17px;line-height:26px;text-align:left`;
  const small = `margin:0 0 4px;${font};font-size:13px;line-height:20px;text-align:left;color:#55585d`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark">
<title>${subject}</title>
<style>@import url('https://fonts.googleapis.com/css2?family=Overpass:wght@400;650&family=Readex+Pro:wght@400;600&display=swap');</style>
<style>
@media (prefers-color-scheme: dark) {
  .ground { background: #1b1c1e !important; }
  .paper { background: #28292c !important; color: #f1f1f2 !important; }
  .paper .quiet { color: #a9acb2 !important; }
  .paper .link { color: #8db4f5 !important; }
}
</style>
</head>
<body class="ground" style="margin:0;padding:0;background:#ecedee">
<table role="presentation" class="ground" width="100%" cellpadding="0" cellspacing="0" style="background:#ecedee"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" class="paper" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;color:#1c1d1f;border-radius:28px;border-collapse:separate;overflow:hidden">
<tr><td style="background:#4e5156;border-radius:28px 28px 0 0"><img src="cid:sign" width="600" alt="Dawnhaul. ${sign}" style="display:block;width:100%;height:auto;border:0;border-radius:28px 28px 0 0;color:#ffffff;${font};font-size:24px;line-height:34px;font-weight:650"></td></tr>
<tr><td style="padding:32px 32px 28px">
<p style="${text}">${english.replace(':', '.')}</p>
<p lang="ar" dir="rtl" style="${text}">${arabic.replace(':', '.')}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td style="background:#1c4fa8;border-radius:28px"><a href="${href}" style="display:block;padding:10px 32px;text-align:center;${font};font-size:17px;line-height:25px;font-weight:650;color:#ffffff;text-decoration:none">${button[0]}<br><span lang="ar" dir="rtl">${button[1]}</span></a></td></tr></table>
<p style="${small};word-break:break-all"><a class="link" href="${href}" style="color:#1c4fa8">${href}</a></p>
<p class="quiet" style="${small};padding-top:16px">${NOT_YOU}</p>
<p class="quiet" lang="ar" dir="rtl" style="${small}">${NOT_YOU_AR}</p>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}

export async function mail(to: string, letter: keyof typeof LETTERS, link: string) {
  const { subject, english, arabic } = LETTERS[letter];
  await post.sendMail({
    from: { name: 'Dawnhaul', address: MAIL_USER },
    to,
    subject,
    text: `${english}\n${arabic}\n\n${link}\n\n${NOT_YOU}\n${NOT_YOU_AR}\n`,
    html: page(letter, link),
    attachments: [
      {
        filename: 'dawnhaul.jpg',
        path: fileURLToPath(new URL(`./letters/${letter}.jpg`, import.meta.url)),
        cid: 'sign',
        contentDisposition: 'inline',
      },
    ],
  });
}
