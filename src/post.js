import "./styles.css";

const magnetField = document.querySelector("[data-magnet-field]");
if (magnetField) import("./magnet-field.js").then(({ setupMagnetField }) => setupMagnetField(magnetField, document.querySelector(".post")));
