import "./styles.css";
import { renderFooter, renderHeader } from "./chrome.js";

const shell = document.querySelector(".site-shell");
shell.insertAdjacentHTML("afterbegin", renderHeader());
shell.insertAdjacentHTML("beforeend", renderFooter());
