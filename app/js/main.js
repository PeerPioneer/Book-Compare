class MainView {
    constructor(container, snackbar) {
        this.c = container;
        this.snackbar = snackbar;
        // (0.11.0: "Compare two single pictures" and "Try the samples" are gone; the examples are a project, see js/examples.js)
        this.select_images_btn = document.getElementById('image_select_btn');
        this.books_btn = document.getElementById('books_btn');
        this.books_btn.onclick = () => {
            this.c.dispatchEvent(new CustomEvent('books'));
        }

        this.file_input = document.getElementById('image_select_input');

        if (this.select_images_btn) this.select_images_btn.onclick = this.select_images.bind(this);
        if (this.file_input) this.file_input.onchange = this.handle_files.bind(this);
    }

    async select_images() {
        if(this.file_input) {
            this.file_input.click();
        }

    }

    async handle_files(e) {
        if (e.target.files.length == 0) {
            // TODO: Raise an event to show toast / snackbar
            this.snackbar.MDCSnackbar.open();
            return;
        }

        // TODO: Raise warning if more than 2 images are selected.
        const { files } = e.target;
        const urls = [];
        const selected_filename_list = [];
        for (let i = 0; i < Math.min(2, files.length); i++) {
            let f = files[i];
            if (window.BCTiff && BCTiff.isTiff(f)) {        // 0.24.0: a TIFF scan is shown as a PNG picture made from it (js/tiff.js)
                try { f = await BCTiff.picture(f); } catch (err) { alert('“' + f.name + '” could not be read: ' + err.message); e.target.value = null; return; }
            }
            urls.push(URL.createObjectURL(f));
            selected_filename_list.push(files[i].name);
        }

        const ev = new CustomEvent('select_image', {
            detail: {
                urls,
                selected_filename_list
            }
        });
        this.c.dispatchEvent(ev);

        e.target.value = null;
    }
}
