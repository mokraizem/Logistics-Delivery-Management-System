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
  confirm: [
    'Confirm your email for Dawnhaul',
    'Open this link within an hour to confirm your address and sign in:',
    'افتح هذا الرابط خلال ساعة لتأكيد بريدك وتسجيل الدخول:',
  ],
  reset: [
    'A new password for Dawnhaul',
    'Open this link within an hour to choose a new password:',
    'افتح هذا الرابط خلال ساعة لاختيار كلمة مرور جديدة:',
  ],
} as const;

export async function mail(to: string, letter: keyof typeof LETTERS, link: string) {
  const [subject, english, arabic] = LETTERS[letter];
  const text = `${english}\n${arabic}\n\n${link}\n\nIf this was not you, delete this email. Nothing changes.\nإن لم تطلب ذلك فاحذف هذه الرسالة، ولن يتغير شيء.\n`;
  await post.sendMail({ from: { name: 'Dawnhaul', address: MAIL_USER }, to, subject, text });
}
