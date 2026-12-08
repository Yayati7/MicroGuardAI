import { Component, input } from '@angular/core';

@Component({
  selector: 'mg-brand',
  host: { class: 'brand' },
  template: `
    <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#4db6ac"/>
      <path d="M16 5l9 3.500v7c0 5.500-3.700 9.500-9 11.500-5.300-2-9-6-9-11.500v-7z" fill="#0c0d10"/>
      <path d="M16 11.500l-4.500 8h9z" fill="none" stroke="#4db6ac" stroke-width="1.400"/>
      <g fill="#4db6ac"><circle cx="16" cy="11.500" r="2"/><circle cx="11.500" cy="19.500" r="2"/><circle cx="20.500" cy="19.500" r="2"/></g>
    </svg>
    @if (!compact()) { <span class="brand-name" translate="no">MicroGuard AI</span> }
  `,
})
export class Brand {
  compact = input(false);
}
