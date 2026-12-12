(() => {
  const path = '/ubu-maker?assessment=web-ai';
  function add(parent, tag, text) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    parent.append(element);
    return element;
  }

  window.mountWebAiAssessment = async (member, api) => {
    if (member.employee !== 'U03014' || member.demo || member.preview) return;
    const content = document.querySelector('#content');
    const direct = new URLSearchParams(location.search).get('assessment') === 'web-ai';
    try {
      const status = await api('web-ai-assessment/status');
      if (!status.assigned || !content.isConnected) return;
      if (!direct) {
        const link = add(content, 'a', 'Ubu Maker to be · Tes saya');
        link.className = 'btn secondary';
        link.href = path;
        return;
      }
      content.replaceChildren();
      const config = status.definition;
      add(content, 'h3', config?.title || 'Tes Web Developer dan Digital Improvement');
      if (status.submission) {
        add(content, 'p', 'Jawaban telah diterima. Nomor bukti ' + status.submission.receipt + '.');
        return;
      }
      if (!status.enabled) {
        add(content, 'p', 'Tes belum dibuka. Hubungi HR untuk melengkapi CV dan tahapan seleksi.');
        return;
      }

      add(content, 'p', config.intro);
      add(
        content,
        'p',
        'Jangan unggah data pegawai, data tamu, atau kredensial ke alat AI. Pastikan tautan prototipe bisa diakses reviewer.',
      );
      const form = add(content, 'form');
      const fields = [...config.sections, ...config.work];
      const key = 'ubu-web-ai-draft:' + member.id;
      let draft = {};
      try {
        draft = JSON.parse(sessionStorage.getItem(key) || '{}');
      } catch {}
      function answer(field) {
        const label = add(
          form,
          'label',
          field.title + (field.points ? ' · ' + field.points + ' poin' : ''),
        );
        add(label, 'small', field.prompt);
        const input = add(label, 'textarea');
        input.name = field.id;
        input.rows = 5;
        input.maxLength = 5000;
        input.required = true;
        input.value = draft[field.id] || '';
      }
      config.sections.forEach(answer);
      add(form, 'h4', 'Remunerasi dan pola kerja');
      add(form, 'p', 'Bagian ini dibahas dengan HR dan tidak masuk skor kompetensi.');
      config.work.forEach(answer);
      form.oninput = () => {
        try {
          sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(new FormData(form))));
        } catch {}
      };
      const label = add(form, 'label');
      const check = add(label, 'input');
      check.type = 'checkbox';
      check.required = true;
      label.append(
        ' Saya sudah memeriksa jawaban dan hanya menggunakan data dummy pada prototipe.',
      );
      const submit = add(form, 'button', 'Kirim jawaban final');
      const message = add(form, 'p');
      message.setAttribute('role', 'status');
      form.onsubmit = async event => {
        event.preventDefault();
        if (!confirm('Kirim jawaban ke HR? Setelah dikirim jawaban akan terkunci.')) return;
        submit.disabled = true;
        try {
          const result = await api('web-ai-assessment/submit', {
            answers: Object.fromEntries(new FormData(form)),
            confirm: check.checked,
          });
          try {
            sessionStorage.removeItem(key);
          } catch {}
          form.replaceWith(message);
          message.textContent = 'Jawaban telah diterima. Nomor bukti ' + result.receipt + '.';
        } catch (error) {
          message.textContent = error.message;
          submit.disabled = false;
        }
      };
    } catch (error) {
      if (direct && content.isConnected) add(content, 'p', error.message);
    }
  };

  window.renderWebAiReview = (parent, assessment) => {
    const section = add(parent, 'section');
    section.className = 'panel';
    add(section, 'h4', 'Tes Web Developer dan Digital Improvement');
    add(
      section,
      'p',
      assessment.cvAttached
        ? 'PDF CV terverifikasi.'
        : 'PDF CV belum terverifikasi. Unggah PDF CV untuk membuka tes.',
    );
    const {submission} = assessment;
    if (submission) {
      add(section, 'p', 'Jawaban diterima · ' + submission.receipt);
      const config = assessment.definition;
      for (const field of [...config.sections, ...config.work]) {
        add(
          section,
          'h5',
          field.title + (field.points ? ' · Maks. ' + field.points + ' poin' : ' · Di luar skor'),
        );
        add(section, 'p', submission.answers[field.id]).className = 'preline';
      }
    } else if (assessment.enabled) {
      add(section, 'p', 'Tes siap dikerjakan melalui akun intern Edwinda.');
      const link = add(section, 'a', 'Tautan untuk peserta');
      link.href = path;
    } else if (assessment.cvAttached) {
      add(section, 'p', 'Tes dibuka pada tahap shortlist, wawancara, atau assessment.');
    }
  };
})();
