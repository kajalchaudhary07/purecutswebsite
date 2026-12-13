export function firebasePhoneErrorMessage(error: any): string {
  switch (error?.code) {
    case "auth/invalid-phone-number":
      return "Please enter a valid 10-digit Indian mobile number.";
    case "auth/too-many-requests":
      return "Too many OTP attempts from this number or device. Please wait a few minutes and try again.";
    case "auth/quota-exceeded":
      return "Daily SMS limit reached. Please try again later.";
    case "auth/billing-not-enabled":
      return "SMS quota is not active on Firebase. Please enable billing or test numbers in Firebase Console.";
    case "auth/operation-not-allowed":
      return "Phone sign-in is turned off in Firebase. Turn it on under Firebase Authentication → Sign-in method → Phone.";
    case "auth/unauthorized-domain": {
      const host =
        typeof window !== "undefined" ? window.location.hostname : "this website";
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
        return `Phone login does not work on IP address "${host}". Open http://localhost:3000 instead.`;
      }
      return `The website address "${host}" is not added in Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    case "auth/invalid-app-credential":
    case "auth/missing-app-credential":
    case "auth/captcha-check-failed":
      return "Security check (reCAPTCHA) did not pass. Please tick the 'I am not a robot' box if shown, disable any ad-blocker, or open using http://localhost:3000.";
    case "auth/invalid-verification-code":
      return "Wrong OTP entered. Please check the 6-digit SMS code and try again.";
    case "auth/code-expired":
      return "This OTP has expired. Please click Resend OTP for a fresh code.";
    case "auth/network-request-failed":
      return "Network error while contacting Google login servers. Check your internet connection and try again.";
    default:
      return error?.message || "Unable to complete OTP check. Please try again.";
  }
}
