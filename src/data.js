export const profile = {
  name: "Throw",
  location: "Sweden",
  steamLevel: 250,
  description: ["C++ developer.", "CS2 enjoyer."],
  avatar: "/pfp.jpg",
  portrait: "/pfp-560.webp",
  discord: "ThrowTop",
};

export const links = [
  {
    label: "Steam",
    icon: "steam",
    href: "https://steamcommunity.com/profiles/76561198952505877",
  },
  {
    label: "GitHub",
    icon: "github",
    href: "https://github.com/ThrowTop",
  },
  {
    label: "Main YouTube",
    icon: "youtube",
    href: "https://www.youtube.com/@ThrowTop",
  },
  {
    label: "Clips YouTube",
    icon: "youtube",
    href: "https://www.youtube.com/@ThrowClips",
  },
];

export const projects = [
  {
    name: "keetv2",
    description: "Peer-to-peer voice, chat, file sharing and screen sharing for Windows. No servers and no Electron: native C++ on my own UI framework, drawn with Direct3D 11.",
    image: { src: "/projects/keetv2.webp", alt: "A keetv2 group voice call with chat below it", width: 1280, height: 800 },
    links: [
      { label: "Download", href: "https://github.com/ThrowTop/keetv2-releases/releases/latest" },
      { label: "About", href: "https://github.com/ThrowTop/keetv2-releases" },
    ],
  },
  {
    name: "mg75-pro",
    description: "Custom firmware and a native Windows app for the IROK MG75 PRO Hall-effect keyboard. Speed-based early actuation, depth-based SOCD, less filtering and better macros.",
    image: { src: "/projects/mg75-pro.webp", alt: "The mg75-pro app showing per-key actuation, Intent Trigger and SOCD settings", width: 1440, height: 900 },
    links: [
      { label: "GitHub", href: "https://github.com/ThrowTop/mg75-pro" },
      { label: "Read the write-up", href: "/blog/mg75-pro-firmware/" },
    ],
  },
  {
    name: "JA11 EQ",
    description: "Browser equalizer for the FiiO JA11 USB DAC.",
    href: "/ja11/",
  },
  {
    name: "HyprWin",
    description: "C++ shortcut tool and window manager.",
    href: "https://github.com/ThrowTop/HyprWin",
  },
  {
    name: "YouTube Uploader",
    description: "Simple and efficient YouTube uploader.",
    href: "https://github.com/ThrowTop/auto_uploader",
  },
  {
    name: "Finalmouse CLI",
    description: "Simple Finalmouse polling rate changer CLI.",
    href: "https://github.com/ThrowTop/finalmouse",
  },
];

export const posts = [
  {
    title: "Patching my keyboard's firmware",
    description: "Reverse engineering the IROK MG75 PRO in IDA and patching what I found.",
    date: "2026-12-22",
    href: "/blog/mg75-pro-firmware/",
  },
];

export const cs2Settings = [
  ["DPI", "800"],
  ["Sensitivity", "1.10", "880 eDPI"],
  ["Resolution", "1440x1080", "360 Hz"],
  ["Aspect Ratio", "4:3", "Stretched"],
];

export const setup = [
  {
    title: "Setup",
    items: [
      ["CPU", "Ryzen 7 7800X3D"],
      ["GPU", "RTX 4070 Super"],
      ["RAM", "DDR5 6000 MT/s"],
      ["Storage", "Samsung 990 Pro 2 TB NVMe"],
      ["Motherboard", "B650E Aorus Elite X AX ICE"],
      ["OS", "Windows 11 26H2"],
      ["Display", "Zowie XL2566K 360Hz"],
    ],
  },
  {
    title: "Audio & Peripherals",
    items: [
      ["Mic", "RODE XDM-100"],
      ["Headset/IEM", "HyperX Cloud II / KZ ZS10 Pro"],
      ["DAC", "FiiO JA11"],
      ["Mouse", "Finalmouse ULX Prophecy 8KHz"],
      ["Keyboard", "IROK MG75 Pro 8KHz"],
      ["Tools", "OBS, Equalizer APO, HyprWin"],
    ],
  },
];

export const schema = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "ThrowTop",
  url: "https://throwtop.dev/",
  sameAs: [
    "https://github.com/ThrowTop",
    "https://steamcommunity.com/profiles/76561198952505877",
    "https://www.youtube.com/@ThrowTop",
    "https://www.youtube.com/@ThrowClips",
  ],
};
