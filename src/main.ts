import './style.css';
import { startApp } from './ui/app.js';

const root = document.querySelector<HTMLElement>('#app');
if (root) startApp(root);
