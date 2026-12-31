/**
 * Tampilan sementara untuk tab yang akan dibangun pada tahap berikutnya.
 */

import { el } from '../state.js';

export function renderPlaceholder(container, title, description) {
  const card = el('section', { className: 'card', style: 'margin-top: 24px;' },
    el('h1', { className: 'hero-title', style: 'font-size:1.5rem;', text: title }),
    el('p', { className: 'hero-subtitle', style: 'margin-top:8px;', text: description })
  );
  container.replaceChildren(card);
}
