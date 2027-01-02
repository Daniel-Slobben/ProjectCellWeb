import {Component} from '@angular/core';

/**
 * Artist's palette drawn on a 15x15 pixel grid, to match the blocky bar font.
 * Sizes to 1.4em and takes the surrounding text colour.
 */
@Component({
  selector: 'palette-icon',
  standalone: true,
  template: `
    <svg viewBox="0 0 15 15" shape-rendering="crispEdges" aria-hidden="true">
      <rect x="4" y="0" width="7" height="1"/>
      <rect x="2" y="1" width="11" height="1"/>
      <rect x="1" y="2" width="6" height="1"/>
      <rect x="9" y="2" width="5" height="1"/>
      <rect x="1" y="3" width="6" height="1"/>
      <rect x="9" y="3" width="5" height="1"/>
      <rect x="0" y="4" width="3" height="1"/>
      <rect x="5" y="4" width="10" height="1"/>
      <rect x="0" y="5" width="3" height="1"/>
      <rect x="5" y="5" width="6" height="1"/>
      <rect x="13" y="5" width="2" height="1"/>
      <rect x="0" y="6" width="11" height="1"/>
      <rect x="13" y="6" width="2" height="1"/>
      <rect x="0" y="7" width="15" height="1"/>
      <rect x="0" y="8" width="2" height="1"/>
      <rect x="4" y="8" width="10" height="1"/>
      <rect x="0" y="9" width="2" height="1"/>
      <rect x="4" y="9" width="7" height="1"/>
      <rect x="0" y="10" width="8" height="1"/>
      <rect x="1" y="11" width="7" height="1"/>
      <rect x="1" y="12" width="9" height="1"/>
      <rect x="2" y="13" width="8" height="1"/>
      <rect x="4" y="14" width="5" height="1"/>
    </svg>
  `,
  styles: [`
    svg {
      height: 1.4em;
      width: 1.4em;
      fill: currentColor;
      vertical-align: -0.3em;
    }
  `]
})
export class PaletteIconComponent {
}
