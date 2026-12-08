import { Component } from '@angular/core';

/** Static picture of the report workspace for the public pages. Labelled as an example. */
@Component({
  selector: 'mg-preview',
  template: `
    <figure class="preview" aria-label="Illustrative example of an assessment: a findings list, one finding and its retrieved evidence">
      <div class="pv-bar" aria-hidden="true"><span>Assessment</span><span class="pv-tag">Illustrative example</span></div>
      <div class="pv-body" aria-hidden="true">
        <ul>
          <li data-sev="High" class="on"><b>High</b>No rate limiting at the gateway</li>
          <li data-sev="Medium"><b>Medium</b>Single shared database</li>
          <li data-sev="Low"><b>Low</b>No tracing between services</li>
        </ul>
        <div class="pv-detail">
          <strong>No rate limiting at the gateway</strong>
          <small>Root cause</small><span>No limiter filter is configured.</span>
          <small>Recommended</small><span>Add a RequestRateLimiter filter.</span>
          <code>+ filters:<br>+&nbsp;&nbsp;- name: RequestRateLimiter</code>
        </div>
        <div class="pv-ev"><small>Retrieved evidence</small><span>Spring Cloud Gateway</span><q>The RequestRateLimiter filter determines if a request is allowed to proceed…</q></div>
      </div>
    </figure>`,
})
export class ProductPreview {}
