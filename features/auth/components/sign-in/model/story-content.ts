import type { SignInStage, StoryContent } from "./types";

export const SIGN_IN_STORY_CONTENT: Record<SignInStage, StoryContent> = {
  organization: {
    title: "Welcome to your \n workspace.",
    description:
      "Find your organisation's workspace, then sign in with your admin account.",
    footer: "Your organisation workspace",
  },
  credentials: {
    title: "Secure Access.",
    description:
      "Use the email address and password linked to your administrator account.",
    footer: "Administrator sign in",
  },
  verify: {
    title: "Verify Your Identity",
    description:
      "Enter the code sent to your email to finish signing in.",
    footer: "Account verification",
  },
  "password-expired": {
    title: "Protect Your Access.",
    description:
      "Reset your password to regain access to your workspace.",
    footer: "Password reset",
  },
};
