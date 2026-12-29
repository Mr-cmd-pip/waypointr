declare module 'lighthouse' {
  const lighthouse: (url: string, options: any) => Promise<{
    report: string | string[];
    lhr: { categories: Record<string, { score: number }> };
  }>;
  export default lighthouse;
}

declare module 'chrome-launcher' {
  const chromeLauncher: {
    launch(options: { chromeFlags: string[] }): Promise<{ port: number; kill(): Promise<void> }>;
  };
  export default chromeLauncher;
}
