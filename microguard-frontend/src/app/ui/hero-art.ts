import { Component } from '@angular/core';

/** Isometric picture of a layered architecture being scanned. Decorative and labelled as an example. */
@Component({
  selector: 'mg-hero-art',
  template: `
    <figure class="hero-art" aria-label="Illustrative example: a gateway, services and data layer being scanned, with one high risk found">
      <svg viewBox="0 0 520 470" aria-hidden="true">
        @for (layer of layers; track layer.name) {
          <g [attr.transform]="'translate(0 ' + layer.y + ')'">
            <g class="slab">
              <path class="side-l" d="M40 110L250 215v16L40 126z"/>
              <path class="side-r" d="M460 110L250 215v16l210-105z"/>
              <path class="top" d="M250 5l210 105-210 105L40 110z"/>
              @for (n of layer.nodes; track $index) {
                <g [attr.transform]="'translate(' + n[0] + ' ' + n[1] + ')'" [class.risk]="n[2]">
                  <path class="cube-l" d="M-26 0L0 13v22L-26 22z"/>
                  <path class="cube-r" d="M26 0L0 13v22l26-13z"/>
                  <path class="cube-t" d="M0-13L26 0 0 13-26 0z"/>
                </g>
              }
              <text x="52" y="150" transform="rotate(26.5 52 150)">{{ layer.name }}</text>
            </g>
          </g>
        }
        <path class="beam" d="M155 128v250M250 175v140M345 128v250"/>
        <path class="scan" d="M250 20l210 105-210 105L40 125z"/>
        <circle class="ping" cx="345" cy="232" r="9"/>
        <path class="lead" d="M345 232L420 196"/>
      </svg>
      <figcaption>
        <b>High risk</b><span>No rate limiting at the gateway</span><small>Illustrative example</small>
      </figcaption>
    </figure>`,
})
export class HeroArt {
  // Drawn bottom layer first so upper layers overlap it. Third value marks the risky node.
  readonly layers = [
    { name: 'DATA', y: 240, nodes: [[180, 105, 0], [300, 105, 0], [250, 150, 0]] },
    { name: 'SERVICES', y: 120, nodes: [[250, 62, 0], [155, 110, 0], [345, 112, 1], [250, 158, 0]] },
    { name: 'GATEWAY', y: 0, nodes: [[250, 105, 0]] },
  ];
}
