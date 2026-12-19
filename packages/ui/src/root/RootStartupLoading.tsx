import type { ReactNode } from "react";
import { cn } from "@/components/lib/utils.js";

interface RootStartupLoadingProps {
  label: string;
  children?: ReactNode;
  busy?: boolean;
}

export function RootStartupLoading({ label, children, busy = true }: RootStartupLoadingProps) {
  return (
    <div
      // Web 端全局 html/body/#root 为 Electron 透明背景让路，React 接管后会替换 HTML 启动壳。
      // 这里必须由阻塞态自身承接主题背景，否则远控链接会在 Root 恢复期间继续露出浏览器白底。
      className="flex h-full min-h-dvh flex-col items-center justify-center gap-6 bg-background text-foreground"
      role="status"
      aria-busy={busy}
      aria-label={label}
      data-testid="root-startup-loading"
    >
      <ZCodeStartupLogoBadge />
      {children}
    </div>
  );
}

/** 初始化与引导共用品牌图标，保持底色、描边、圆角和标志比例一致。 */
export function ZCodeStartupLogoBadge({
  animated = true,
  size = "default",
}: {
  animated?: boolean;
  size?: "default" | "titlebar";
}) {
  return (
    <div
      data-desktop-logo-badge={size === "titlebar" ? "true" : undefined}
      className={cn(
        "relative flex items-center justify-center bg-[linear-gradient(180deg,#000000_0%,#151718_100%)] text-[#ffffff] before:pointer-events-none before:absolute before:inset-0 before:rounded-[inherit] before:border before:border-[rgba(255,255,255,0.1)] before:content-['']",
        size === "titlebar"
          ? "size-5 rounded shadow-sm/20 before:border-white/20"
          : "size-24 rounded-3xl shadow-xl/20",
      )}
    >
      <ZCodeStartupLogo
        className={size === "titlebar" ? "size-auto w-3.25" : "h-auto w-14"}
        animated={animated}
      />
    </div>
  );
}

export function ZCodeStartupLogo({
  className,
  animated = true,
}: {
  className?: string;
  animated?: boolean;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      className={cn("shrink-0 text-current", className)}
      aria-hidden="true"
      focusable="false"
    >
      {animated ? (
        <animate
          attributeName="opacity"
          begin="3s"
          dur="1.8s"
          repeatCount="indefinite"
          values="1;0.4;1"
        />
      ) : null}
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M116 9H63L61 11L59 15V17H101L102 18L100 22L98 24L96 29L94 31L92 36L87 43L85 48L83 50L81 55L76 62L75 65H104L105 66V76L104 77H56L55 76L57 72L59 70L61 65L63 63L64 60L66 58L68 53L70 51L72 46L77 39L79 34L81 32L82 28H52L50 30L48 35L46 37L45 40L42 44L40 43L35 33L31 28H1L4 35L6 37L8 42L10 44L11 47L13 49L15 54L17 56L19 61L21 63L22 66L24 68L26 72L22 80L17 87L15 92L13 94L11 99L9 101L8 104H51L56 97L55 96H23L22 95L35 72L33 68L31 66L30 63L28 61L26 56L24 54L22 49L20 47L18 42L16 40L15 38L16 36H27L30 40L31 43L33 45L35 50L37 52L39 57L42 61L44 56L46 54L48 49L50 47L52 42L54 40L56 36H68L69 37L67 39L65 44L63 46L61 51L59 53L57 58L52 65L50 70L48 72L46 77L44 79L41 85H113V58H90L89 56Z"
      />
    </svg>
  );
}
