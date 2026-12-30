/// <reference types="node" />
import { readFileSync } from 'fs';
import { join } from 'path';

const TEMPLATE = readFileSync(join(__dirname, 'list-categories-pos.component.html'), 'utf8');
const STYLES = readFileSync(join(__dirname, 'list-categories-pos.component.scss'), 'utf8');

function extractRule(styles: string, selector: string): string {
  const start = styles.indexOf(selector);
  if (start < 0) {
    return '';
  }

  const open = styles.indexOf('{', start);
  let depth = 0;

  for (let i = open; i < styles.length; i++) {
    if (styles[i] === '{') {
      depth++;
    } else if (styles[i] === '}') {
      depth--;
      if (depth === 0) {
        return styles.slice(start, i + 1);
      }
    }
  }

  return styles.slice(start);
}

function desktopStyles(): string {
  const mediaStart = STYLES.indexOf('@media (max-width: 767px)');
  return mediaStart < 0 ? STYLES : STYLES.slice(0, mediaStart);
}

function mobileStyles(): string {
  return extractRule(STYLES, '@media (max-width: 767px)');
}

function categoryCardTemplate(): string {
  const start = TEMPLATE.indexOf('class="icategory"');
  const end = TEMPLATE.indexOf('</div>', start);
  return TEMPLATE.slice(start, end);
}

function hasFixedHeight(rule: string, pixels: string): boolean {
  return new RegExp(`(?<!min-)height:\\s*${pixels}`).test(rule);
}

describe('ListCategoriesPosComponent tarjetas de categoría', () => {
  describe('plantilla en vista grid', () => {
    it('cada tarjeta de categoría contiene imagen y nombre', () => {
      const card = categoryCardTemplate();

      expect(TEMPLATE).toContain('class="row categories-list"');
      expect(TEMPLATE).toContain('class="icategory"');
      expect(card).toContain('<img');
      expect(card).toContain('class="image-title"');
      expect(card).toContain('category.description');
    });

    it('el nombre de la tarjeta se muestra dentro de image-title', () => {
      const card = categoryCardTemplate();

      expect(card).toMatch(/<div class="image-title">\{\{\s*category\.description/);
    });
  });

  describe('estilos de hover y click estables', () => {
    it('.icategory ya no usa height fijo 160px; usa min-height 160px, height auto y overflow hidden', () => {
      const icategoryRule = extractRule(desktopStyles(), '.icategory {');

      expect(icategoryRule).toMatch(/min-height:\s*160px/);
      expect(icategoryRule).toMatch(/height:\s*auto/);
      expect(icategoryRule).toMatch(/overflow:\s*hidden/);
      expect(hasFixedHeight(icategoryRule, '160px')).toBe(false);
    });

    it('en móvil .icategory ya no usa height fijo 130px; usa min-height 130px y height auto', () => {
      const mobileIcategoryRule = extractRule(mobileStyles(), '.icategory {');

      expect(mobileIcategoryRule).toMatch(/min-height:\s*130px/);
      expect(mobileIcategoryRule).toMatch(/height:\s*auto/);
      expect(hasFixedHeight(mobileIcategoryRule, '130px')).toBe(false);
    });

    it('.image-title envuelve el nombre y no se sale de la tarjeta', () => {
      const titleRule = extractRule(STYLES, '.image-title {');

      expect(titleRule).toMatch(/width:\s*100%/);
      expect(titleRule).toMatch(/white-space:\s*normal/);
      expect(titleRule).toMatch(/overflow:\s*hidden/);
      expect(titleRule).toMatch(/word-break:\s*break-word/);
    });

    it('el SCSS de .icategory ya no declara height 160px ni 130px', () => {
      expect(hasFixedHeight(STYLES, '160px')).toBe(false);
      expect(hasFixedHeight(STYLES, '130px')).toBe(false);
    });
  });

  describe('scroll de la grilla de categorías', () => {
    it('categories-list conserva overflow auto', () => {
      const listRule = extractRule(desktopStyles(), '.categories-list {');

      expect(listRule).toMatch(/overflow:\s*auto/);
    });
  });
});
