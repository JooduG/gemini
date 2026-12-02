/**
 * Client-Only SPA Reactive State Class (Runes)
 * For SSR / SvelteKit apps, scope state with `createContext` instead of
 * exporting a module singleton so user state never leaks across requests.
 */
class AppState {
  version = $state("1.0.0");
  theme = $state<"light" | "dark" | "system">("system");
  isDark = $derived(this.theme === "dark");

  toggleTheme() {
    this.theme = this.theme === "light" ? "dark" : "light";
  }
}

export const appState = new AppState();
