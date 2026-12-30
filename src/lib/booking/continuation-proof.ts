import { createHmac, timingSafeEqual } from "node:crypto";
import { bookingIdIsValid } from "./access";

const signature = (value: string, secret: string) => createHmac("sha256", secret).update(`booking-confirmation:${value}`).digest("hex");
export function makeConfirmationProof(accountId: string, tokenId: string, id: string, secret: string) {
  const value = `${accountId}.${tokenId}.${id}`;
  return `${value}.${signature(value, secret)}`;
}
export function parseConfirmationProof(id: string, value: string, secret: string) {
  const [accountId, tokenId, boundId, mac, ...extra] = value.split(".");
  if (extra.length || !bookingIdIsValid(accountId) || !bookingIdIsValid(tokenId) || boundId !== id || !/^[a-f0-9]{64}$/.test(mac ?? "")) return null;
  const expected = signature(`${accountId}.${tokenId}.${boundId}`, secret);
  return timingSafeEqual(Buffer.from(mac), Buffer.from(expected)) ? { id, accountId, tokenId } : null;
}
