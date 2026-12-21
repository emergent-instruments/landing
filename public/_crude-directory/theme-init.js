// Dark by default; set before the styles load so the page never flashes light.
document.documentElement.setAttribute(
  "data-theme",
  localStorage.getItem("cod_theme") === "light" ? "light" : "dark"
);
