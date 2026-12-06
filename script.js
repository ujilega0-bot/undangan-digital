document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.legacy-event').forEach((slide) => slide.remove());

    const shouldUseVerticalSlides = () => {
        const hasTouch = navigator.maxTouchPoints > 1 || window.matchMedia('(pointer: coarse)').matches;
        return window.innerWidth <= 768 || (hasTouch && window.innerWidth <= 1400);
    };

    const swiper = new Swiper('.mainSwiper', {
        direction: shouldUseVerticalSlides() ? 'vertical' : 'horizontal',
        loop: false,
        speed: 700,
        effect: 'slide',
        keyboard: { enabled: true },
        pagination: { el: '.main-pagination', clickable: true },
        navigation: { nextEl: '.main-button-next', prevEl: '.main-button-prev' }
    });

    window.addEventListener('resize', () => {
        const direction = shouldUseVerticalSlides() ? 'vertical' : 'horizontal';
        if (swiper.params.direction !== direction) swiper.changeDirection(direction);
    });

    const gallerySwiper = new Swiper('.gallerySwiper', {
        loop: true,
        speed: 600,
        autoplay: { delay: 3500, disableOnInteraction: false },
        navigation: { nextEl: '.gallery-button-next', prevEl: '.gallery-button-prev' }
    });

    const galleryElement = document.querySelector('.gallerySwiper');
    const galleryLightbox = document.getElementById('galleryLightbox');
    const lightboxImage = document.getElementById('lightboxImage');
    const closeGalleryLightbox = document.getElementById('closeGalleryLightbox');
    const previousLightboxImage = document.getElementById('previousLightboxImage');
    const nextLightboxImage = document.getElementById('nextLightboxImage');
    const galleryPhotos = [...new Map([...galleryElement.querySelectorAll('.gallery-photo')]
        .map((photo) => [photo.currentSrc || photo.src, photo])).values()];
    const couplePhotos = document.querySelectorAll('.couple-png-float img');

    const removeBackdrop = async () => {
        const source = couplePhotos[0];
        if (!source) return;

        try {
            await source.decode();
            const canvas = document.createElement('canvas');
            canvas.width = source.naturalWidth;
            canvas.height = source.naturalHeight;
            const context = canvas.getContext('2d', { willReadFrequently: true });
            if (!context) return;

            context.drawImage(source, 0, 0);
            const image = context.getImageData(0, 0, canvas.width, canvas.height);
            const { data } = image;
            const pixelCount = canvas.width * canvas.height;
            const cornerOffsets = [0, (canvas.width - 1) * 4, (pixelCount - canvas.width) * 4, (pixelCount - 1) * 4];
            const background = cornerOffsets.reduce((color, offset) => ({
                red: color.red + data[offset] / cornerOffsets.length,
                green: color.green + data[offset + 1] / cornerOffsets.length,
                blue: color.blue + data[offset + 2] / cornerOffsets.length
            }), { red: 0, green: 0, blue: 0 });
            const visited = new Uint8Array(pixelCount);
            const queue = new Uint32Array(pixelCount);
            let queueEnd = 0;
            let queueStart = 0;

            const addBackdropPixel = (index) => {
                if (visited[index]) return;
                const offset = index * 4;
                const distance = Math.abs(data[offset] - background.red)
                    + Math.abs(data[offset + 1] - background.green)
                    + Math.abs(data[offset + 2] - background.blue);
                if (distance > 66) return;
                visited[index] = 1;
                queue[queueEnd++] = index;
            };

            for (let x = 0; x < canvas.width; x += 1) {
                addBackdropPixel(x);
                addBackdropPixel((canvas.height - 1) * canvas.width + x);
            }
            for (let y = 0; y < canvas.height; y += 1) {
                addBackdropPixel(y * canvas.width);
                addBackdropPixel(y * canvas.width + canvas.width - 1);
            }

            while (queueStart < queueEnd) {
                const index = queue[queueStart++];
                const x = index % canvas.width;
                const y = Math.floor(index / canvas.width);
                data[index * 4 + 3] = 0;
                if (x > 0) addBackdropPixel(index - 1);
                if (x < canvas.width - 1) addBackdropPixel(index + 1);
                if (y > 0) addBackdropPixel(index - canvas.width);
                if (y < canvas.height - 1) addBackdropPixel(index + canvas.width);
            }

            context.putImageData(image, 0, 0);
            const cutoutSource = canvas.toDataURL('image/png');
            couplePhotos.forEach((photo) => { photo.src = cutoutSource; });
        } catch (error) {
            console.warn('Latar foto pasangan tidak dapat diproses di browser ini.', error);
        }
    };

    removeBackdrop();

    let swipeStart = null;
    let activePhotoIndex = 0;
    let ignoreLightboxClick = false;

    const showLightboxPhoto = (index) => {
        activePhotoIndex = (index + galleryPhotos.length) % galleryPhotos.length;
        const photo = galleryPhotos[activePhotoIndex];
        lightboxImage.src = photo.currentSrc || photo.src;
        lightboxImage.alt = photo.alt;
        gallerySwiper.slideToLoop(activePhotoIndex);
    };

    const closeLightbox = () => {
        galleryLightbox.classList.remove('is-open', 'is-single-photo');
        galleryLightbox.setAttribute('aria-hidden', 'true');
        gallerySwiper.allowTouchMove = true;
        gallerySwiper.autoplay.start();
    };

    couplePhotos.forEach((photo) => {
        photo.addEventListener('click', () => {
            lightboxImage.src = photo.currentSrc || photo.src;
            lightboxImage.alt = photo.alt;
            galleryLightbox.classList.add('is-open', 'is-single-photo');
            galleryLightbox.setAttribute('aria-hidden', 'false');
            gallerySwiper.allowTouchMove = false;
            gallerySwiper.autoplay.stop();
        });
    });

    galleryElement.addEventListener('click', (event) => {
        const photo = event.target.closest('.gallery-photo');
        if (!photo) return;

        activePhotoIndex = galleryPhotos.findIndex((image) => (image.currentSrc || image.src) === (photo.currentSrc || photo.src));
        showLightboxPhoto(activePhotoIndex);
        galleryLightbox.classList.remove('is-single-photo');
        galleryLightbox.classList.add('is-open');
        galleryLightbox.setAttribute('aria-hidden', 'false');
        gallerySwiper.allowTouchMove = false;
        gallerySwiper.autoplay.stop();
    });

    lightboxImage.addEventListener('pointerdown', (event) => {
        swipeStart = { x: event.clientX, y: event.clientY };
        lightboxImage.setPointerCapture(event.pointerId);
    });

    const finishSwipe = (event) => {
        if (!swipeStart) return;
        const distanceX = event.clientX - swipeStart.x;
        const distanceY = event.clientY - swipeStart.y;
        swipeStart = null;

        if (Math.abs(distanceX) > 45 && Math.abs(distanceX) > Math.abs(distanceY)) {
            ignoreLightboxClick = true;
            showLightboxPhoto(activePhotoIndex + (distanceX < 0 ? 1 : -1));
            setTimeout(() => { ignoreLightboxClick = false; }, 0);
        }
    };

    lightboxImage.addEventListener('pointerup', finishSwipe);
    lightboxImage.addEventListener('pointercancel', () => { swipeStart = null; });
    closeGalleryLightbox.addEventListener('click', closeLightbox);
    previousLightboxImage.addEventListener('click', () => showLightboxPhoto(activePhotoIndex - 1));
    nextLightboxImage.addEventListener('click', () => showLightboxPhoto(activePhotoIndex + 1));
    galleryLightbox.addEventListener('click', (event) => {
        if (ignoreLightboxClick) {
            ignoreLightboxClick = false;
            return;
        }
        if (event.target === galleryLightbox || event.target === lightboxImage) closeLightbox();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && galleryLightbox.classList.contains('is-open')) closeLightbox();
    });

    const audio = document.getElementById('weddingMusic');
    const musicIcon = document.getElementById('musicIcon');
    let isPlaying = false;

    async function toggleMusic() {
        if (isPlaying) {
            audio.pause();
            musicIcon.classList.remove('animate-spin');
            musicIcon.classList.replace('fa-music', 'fa-volume-xmark');
            document.getElementById('musicToggle').setAttribute('aria-pressed', 'false');
            isPlaying = false;
        } else {
            try {
                await audio.play();
                musicIcon.classList.add('animate-spin');
                musicIcon.classList.replace('fa-volume-xmark', 'fa-music');
                document.getElementById('musicToggle').setAttribute('aria-pressed', 'true');
                isPlaying = true;
            } catch (error) {
                showToast('Musik belum dapat diputar. Silakan coba lagi.');
            }
        }
    }

    document.getElementById('musicToggle').addEventListener('click', toggleMusic);
    document.getElementById('openInvitation').addEventListener('click', () => swiper.slideNext());
    document.getElementById('enterInvitation').addEventListener('click', () => {
        document.getElementById('introScreen').classList.add('is-open');
        swiper.slideTo(0);
    });

    const weddingDate = new Date('2026-10-24T08:00:00').getTime();
    const timerInterval = setInterval(() => {
        const distance = weddingDate - Date.now();
        if (distance < 0) {
            clearInterval(timerInterval);
            ['days', 'hours', 'minutes', 'seconds'].forEach((id) => {
                document.getElementById(id).innerText = '00';
            });
            return;
        }

        const values = {
            days: Math.floor(distance / (1000 * 60 * 60 * 24)),
            hours: Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
            minutes: Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60)),
            seconds: Math.floor((distance % (1000 * 60)) / 1000)
        };
        Object.entries(values).forEach(([id, value]) => {
            document.getElementById(id).innerText = String(value).padStart(2, '0');
        });
    }, 1000);

    function showToast(message) {
        const toast = document.getElementById('toast');
        document.getElementById('toastMsg').innerText = message;
        toast.classList.remove('opacity-0', 'pointer-events-none');
        toast.classList.add('opacity-100');
        setTimeout(() => {
            toast.classList.remove('opacity-100');
            toast.classList.add('opacity-0', 'pointer-events-none');
        }, 3000);
    }

    async function copyAccount(accountNumber, bankName) {
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(accountNumber);
            } else {
                const tempInput = document.createElement('textarea');
                tempInput.value = accountNumber;
                tempInput.style.position = 'fixed';
                tempInput.style.opacity = '0';
                document.body.appendChild(tempInput);
                tempInput.select();
                document.execCommand('copy');
                tempInput.remove();
            }
            showToast(`Nomor rekening ${bankName} (${accountNumber}) disalin!`);
        } catch (error) {
            showToast(`Salin nomor ${bankName} belum berhasil. Silakan salin manual.`);
        }
    }

    function submitWish(event) {
        event.preventDefault();
        const name = document.getElementById('guestName').value.trim();
        const attendance = document.getElementById('guestAttendance').value;
        const message = document.getElementById('guestMessage').value.trim();
        if (!name || !message) return;

        const wishesList = document.getElementById('wishesList');
        const newWish = document.createElement('div');
        newWish.className = 'p-2.5 bg-white rounded-xl border-l-2 border-gold text-left';
        const badgeColor = attendance === 'Hadir' ? 'bg-green-100 text-green-700'
            : attendance === 'Tidak Hadir' ? 'bg-red-100 text-red-700'
                : 'bg-gray-100 text-gray-700';
        newWish.innerHTML = `
            <div class="flex justify-between items-center mb-0.5">
                <span class="font-bold text-xs text-dark-slate">${escapeHtml(name)}</span>
                <span class="text-[9px] ${badgeColor} px-2 py-0.5 rounded-full font-medium">${attendance}</span>
            </div>
            <p class="text-[11px] text-gray-600">${escapeHtml(message)}</p>
        `;
        wishesList.insertBefore(newWish, wishesList.firstChild);
        document.getElementById('wishForm').reset();
        showToast('Terima kasih atas ucapan & doa restunya!');
    }

    function escapeHtml(value) {
        const element = document.createElement('div');
        element.textContent = value;
        return element.innerHTML;
    }

    document.querySelectorAll('[data-copy-account]').forEach((button) => {
        button.addEventListener('click', () => copyAccount(button.dataset.copyAccount, button.dataset.bankName));
    });
    document.getElementById('wishForm').addEventListener('submit', submitWish);
});
