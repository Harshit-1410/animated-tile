/**
 * Initializes native <dialog> modals for mobile navigation and the Private Enquiry form,
 * following Modern Web Guidance patterns (closedby fallback, aria-invalid sync, polite live announcements).
 */
export function initDialogs() {
  const mobileDialog = document.getElementById('mobile-nav-dialog');
  const mobileBtn = document.getElementById('mobile-menu-btn');
  const enquiryDialog = document.getElementById('enquiry-dialog');
  const openEnquiryBtn = document.getElementById('open-enquiry-btn');
  const stoneSelect = document.getElementById('inq-stone');
  const enquiryForm = document.getElementById('enquiry-form');
  const successMsg = document.getElementById('enquiry-success');

  // Fallback for browsers without native <dialog closedby="any">
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, dialog)) {
          dialog.close();
        }
      });
    }
  }

  // Mobile menu dialog
  if (mobileDialog && mobileBtn) {
    mobileBtn.addEventListener('click', () => {
      mobileBtn.setAttribute('aria-expanded', 'true');
      mobileDialog.showModal();
    });

    mobileDialog.addEventListener('close', () => {
      mobileBtn.setAttribute('aria-expanded', 'false');
      mobileDialog.returnValue = '';
    });

    mobileDialog.querySelectorAll('[data-nav-link]').forEach((link) => {
      link.addEventListener('click', () => {
        mobileDialog.close();
      });
    });
  }

  // Private Enquiry modal dialog
  const openEnquiryWithStone = (stoneName) => {
    if (!enquiryDialog) return;
    if (stoneName && stoneSelect) {
      const match = Array.from(stoneSelect.options).find((o) => o.value === stoneName);
      if (match) stoneSelect.value = stoneName;
    }
    if (successMsg) successMsg.hidden = true;
    enquiryDialog.showModal();
  };

  openEnquiryBtn?.addEventListener('click', () => openEnquiryWithStone());

  document.querySelectorAll('[data-enquire-stone]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openEnquiryWithStone(btn.getAttribute('data-enquire-stone'));
    });
  });

  enquiryDialog?.addEventListener('close', () => {
    enquiryDialog.returnValue = '';
  });

  // Accessible form validation & ARIA sync (Modern Web Guidance pattern)
  if (enquiryForm) {
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.classList.add('visually-hidden');
    document.body.append(announcer);

    let announceTimer = null;
    let announcedField = null;
    const flagged = new WeakSet();
    const announced = new WeakSet();
    const dirtyFallback = new WeakMap();
    const supportsUserInvalid = CSS.supports('selector(:user-invalid)');

    const linkError = (el, shown) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    };

    const spokenText = (node) => {
      const copy = node.cloneNode(true);
      copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      return copy.textContent.replace(/\s+/g, ' ').trim();
    };

    const announceError = (el) => {
      const errorEl = document.getElementById(el.dataset.error);
      if (!errorEl) return;
      const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
      window.clearTimeout(announceTimer);
      announcer.textContent = '';
      announcedField = el;
      announceTimer = window.setTimeout(() => {
        announcer.textContent = label + spokenText(errorEl);
      }, 450);
    };

    const isFieldUserInvalid = (el) => {
      if (supportsUserInvalid) return el.matches(':user-invalid');
      const state = dirtyFallback.get(el);
      return Boolean(state?.hasBlurred && !el.validity.valid);
    };

    const syncAria = (el, announce = false) => {
      if (!el.matches?.('input, select, textarea')) return;
      const invalid = isFieldUserInvalid(el);

      if (!supportsUserInvalid) {
        const state = dirtyFallback.get(el);
        el.classList.toggle('user-invalid-fallback', Boolean(state?.hasBlurred && !el.validity.valid));
      }

      if (invalid) {
        if (announce && !announced.has(el)) {
          announceError(el);
          announced.add(el);
        }
        el.setAttribute('aria-invalid', 'true');
        linkError(el, true);
        flagged.add(el);
      } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
        el.setAttribute('aria-invalid', 'false');
        linkError(el, false);
        flagged.delete(el);
        announced.delete(el);
        if (announcedField === el) {
          window.clearTimeout(announceTimer);
          announcer.textContent = '';
        }
      }
    };

    enquiryForm.querySelectorAll('input, select, textarea').forEach((el) => syncAria(el));

    enquiryForm.addEventListener(
      'blur',
      (e) => {
        const el = e.target;
        if (!el.matches?.('input, select, textarea')) return;
        const state = dirtyFallback.get(el) || { hasInteracted: false, hasBlurred: false };
        state.hasBlurred = true;
        dirtyFallback.set(el, state);
        syncAria(el, true);
      },
      true
    );

    enquiryForm.addEventListener('input', (e) => {
      const el = e.target;
      if (!el.matches?.('input, select, textarea')) return;
      const state = dirtyFallback.get(el) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyFallback.set(el, state);
      if (el.hasAttribute('aria-invalid')) syncAria(el);
    });

    enquiryForm.addEventListener('submit', (e) => {
      e.preventDefault();

      const fields = Array.from(enquiryForm.querySelectorAll('input, select, textarea'));
      let firstInvalid = null;

      for (const field of fields) {
        if (!field.checkValidity()) {
          dirtyFallback.set(field, { hasInteracted: true, hasBlurred: true });
          announced.add(field);
          syncAria(field, false);
          if (!firstInvalid) firstInvalid = field;
        } else {
          syncAria(field, false);
        }
      }

      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      // Valid submission feedback
      if (successMsg) {
        successMsg.hidden = false;
      }
      enquiryForm.reset();
      fields.forEach((el) => {
        dirtyFallback.delete(el);
        el.classList.remove('user-invalid-fallback');
        syncAria(el, false);
      });
    });
  }
}
