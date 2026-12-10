/** One message, ready to send. Both transports take exactly this and nothing else. */
export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};
