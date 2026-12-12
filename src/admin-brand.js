// Blobjot shape scale, shared by the admin shell and product frames.
export const workbenchCorners = `:root {
  --ei-radius-xs: 6px;
  --ei-radius-sm: 8px;
  --ei-radius-md: 10px;
  --ei-radius-lg: 14px;
}`;
export const themeScriptIntegrity = 'sha256-nJMjUfnPkjmHXGMCrE87tamddxGUp6Obwg7NQz/Pcv8=';
export const rowsScriptIntegrity = 'sha256-Xeo5h7fHXO3hfafD0fLIkNLQDViK8lcgW/PD5CxGSvc=';
export const outreachScriptIntegrity =
  'sha256-SIEeiiiuW5I2h+kdUqNfdgmtPUqMLu4BVRcfGPETCec=';
export const scrollScriptIntegrity =
  'sha256-nsoPAHI9Ok2UgmMeyK2ebYTvcI/S68+v4iRdzscj0lE=';
export const widthScriptIntegrity = 'sha256-rP7DhO3FGAFMpFe3J1kow3/AvSx7FuWI+ja/WyE+mqI=';
// The workspace uses the same brand assets as the Ei landing page.
export const brandHead = `
<link rel="icon" href="/favicon.ico?v=ei" sizes="48x48">
<link rel="icon" href="/favicon.svg?v=ei" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="color-scheme" content="dark light">
<meta name="theme-color" content="#303030">
<script src="/_site/theme.js" integrity="${themeScriptIntegrity}"></script>
<meta property="og:site_name" content="Emergent Instruments">
<meta property="og:title" content="Emergent Instruments admin workspace">
<meta property="og:image" content="https://emergentinstruments.com/og-image.png">
<meta name="twitter:card" content="summary_large_image">`;
