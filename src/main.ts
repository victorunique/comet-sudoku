import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import './ui/styles/tokens.css';
import './ui/styles/app.css';

import { AppController } from './application/controller.js';
import { parseCatalog } from './domain/schema.js';
import { CATALOG } from './generated/catalog.js';

function bootstrap(): void {
  const mountEl = document.getElementById('app');
  if (!mountEl) return;
  const parsed = parseCatalog(CATALOG);
  if (!parsed.ok) return;
  const controller = new AppController(mountEl, parsed.value);
  void controller.start();
}

bootstrap();
