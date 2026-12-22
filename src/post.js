import "./styles.css";
import { renderFooter, renderHeader } from "./chrome.js";

const shell = document.querySelector(".site-shell");
shell.insertAdjacentHTML("afterbegin", renderHeader());
shell.insertAdjacentHTML("beforeend", renderFooter());

const magnetField = document.querySelector("[data-magnet-field]");
if (magnetField) import("./magnet-field.js").then(({ setupMagnetField }) => setupMagnetField(magnetField, document.querySelector(".post")));
