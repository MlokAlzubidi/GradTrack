import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContext.jsx";

function ThemeToggle({ className = "" }) {
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === "light" ? "dark" : "light";
  const actionLabel = `Switch to ${nextTheme} mode`;
  const Icon = theme === "light" ? Sun : Moon;

  return (
    <button
      type="button"
      className={className}
      onClick={toggleTheme}
      aria-label={actionLabel}
      title={actionLabel}
    >
      <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
    </button>
  );
}

export default ThemeToggle;
