// Category thumbnail photos (640px WebP, base64). This module is only
// loaded through a dynamic import (see categoryImages.ts) so the photos
// stay out of the initial bundle and arrive in one cached chunk after
// the page has rendered. They are embedded as data URIs because the
// GitHub snapshot push cannot carry binary files.
import catAi from "./assets/cat-ai";
import catAndroid from "./assets/cat-android";
import catApps from "./assets/cat-apps";
import catBlogger from "./assets/cat-blogger";
import catCommunity from "./assets/cat-community";
import catEarning from "./assets/cat-earning";
import catFacebook from "./assets/cat-facebook";
import catInternet from "./assets/cat-internet";
import catLifestyle from "./assets/cat-lifestyle";
import catProgramming from "./assets/cat-programming";
import catRom from "./assets/cat-rom";
import catTools from "./assets/cat-tools";
import catWindows from "./assets/cat-windows";
import catYoutube from "./assets/cat-youtube";

export const CATEGORY_IMAGES: Record<string, string> = {
  "Technology Updates": catAi as string,
  "Android Tips": catAndroid as string,
  "Facebook tricks": catFacebook as string,
  "Online Earning": catEarning as string,
  "Youtube": catYoutube as string,
  "Tools": catTools as string,
  "LifeStyle": catLifestyle as string,
  "Guidelines": catCommunity as string,
  "Programming": catProgramming as string,
  "Internet Offers": catInternet as string,
  "Android Custom Rom": catRom as string,
  "Apps review": catApps as string,
  "Blogger": catBlogger as string,
  "Windows PC": catWindows as string,
};
