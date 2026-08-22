import type { SVGProps } from "react";

export type IconName =
  | "alert"
  | "arrow-left"
  | "arrow-right"
  | "check"
  | "close"
  | "eye"
  | "eye-off"
  | "journal"
  | "lock"
  | "logout"
  | "map"
  | "meditation"
  | "menu"
  | "message"
  | "minus"
  | "moon"
  | "network"
  | "plus"
  | "refresh"
  | "reset"
  | "spiral";

type Props = SVGProps<SVGSVGElement> & {
  name: IconName;
  size?: number;
};

export default function Icon({ name, size = 20, ...props }: Props) {
  const paths: Record<IconName, React.ReactNode> = {
    alert: <><path d="M12 3 2.7 20h18.6L12 3Z" /><path d="M12 9v4.5" /><path d="M12 17h.01" /></>,
    "arrow-left": <><path d="m15 18-6-6 6-6" /><path d="M9 12h11" /></>,
    "arrow-right": <><path d="m9 18 6-6-6-6" /><path d="M4 12h11" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    close: <><path d="m6 6 12 12" /><path d="M18 6 6 18" /></>,
    eye: <><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" /></>,
    "eye-off": <><path d="m3 3 18 18" /><path d="M10.6 6.2A10.8 10.8 0 0 1 12 6c6 0 9.5 6 9.5 6a15 15 0 0 1-2.1 2.8" /><path d="M6.2 6.2C3.8 8 2.5 12 2.5 12s3.5 6 9.5 6c1.1 0 2.1-.2 3-.5" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
    journal: <><path d="M6 3h11a2 2 0 0 1 2 2v16H7a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2Z" /><path d="M7 3v18" /><path d="M10 8h6" /><path d="M10 12h5" /></>,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    logout: <><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5" /><path d="m16 8 4 4-4 4" /><path d="M20 12H9" /></>,
    map: <><path d="m3 6 5-3 8 3 5-3v15l-5 3-8-3-5 3V6Z" /><path d="M8 3v15" /><path d="M16 6v15" /></>,
    meditation: <><circle cx="12" cy="5" r="2" /><path d="M8 21c.5-4 1.6-6.5 4-8.5 2.4 2 3.5 4.5 4 8.5" /><path d="M5 14c2.2.2 4.6 1.2 7 3.2 2.4-2 4.8-3 7-3.2" /><path d="M4 21h16" /></>,
    menu: <><path d="M4 7h16" /><path d="M4 12h16" /><path d="M4 17h16" /></>,
    message: <path d="M21 14a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v7Z" />,
    minus: <path d="M5 12h14" />,
    moon: <path d="M20 15.5A8 8 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z" />,
    network: <><circle cx="12" cy="5" r="2.5" /><circle cx="5" cy="17" r="2.5" /><circle cx="19" cy="17" r="2.5" /><path d="m10.7 7.2-4.4 7.6" /><path d="m13.3 7.2 4.4 7.6" /><path d="M7.5 17h9" /></>,
    plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
    refresh: <><path d="M20 7v5h-5" /><path d="M4 17v-5h5" /><path d="M6.1 8A7 7 0 0 1 18.3 6L20 12" /><path d="M17.9 16A7 7 0 0 1 5.7 18L4 12" /></>,
    reset: <><path d="M4 4v6h6" /><path d="M5.7 15.5A8 8 0 1 0 6 7l-2 3" /></>,
    spiral: <path d="M12 20a8 8 0 1 1 8-8c0 4-3 7-7 7s-7-2.8-7-6 2.5-5.5 5.5-5.5 5.5 2.2 5.5 4.5-1.8 4-4 4-4-1.5-4-3 1.1-2.5 2.5-2.5 2.5.9 2.5 2" />,
  };

  return (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      viewBox="0 0 24 24"
      width={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}

