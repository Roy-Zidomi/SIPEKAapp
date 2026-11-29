import { requestThemeChoice } from "@/lib/theme-server";

/** For pages outside the app shell, such as sign-in: the device's theme choice applies there too. */
export async function ThemeScope({ children }: { children: React.ReactNode }) {
  return <div className="theme-root" data-theme={await requestThemeChoice()}>{children}</div>;
}
