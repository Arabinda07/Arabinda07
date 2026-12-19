/// <reference types="vite/client" />

declare module '*.md?raw' {
  const src: string;
  export default src;
}

declare module '*.py?raw' {
  const src: string;
  export default src;
}

declare module '*.yml?raw' {
  const src: string;
  export default src;
}

declare module '*.svg?raw' {
  const src: string;
  export default src;
}
