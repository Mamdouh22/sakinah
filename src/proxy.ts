import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

// Locale routing and the remembered language choice only. No data is touched.
export default createMiddleware(routing);

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
