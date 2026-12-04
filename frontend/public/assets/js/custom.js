$(function () {

    // Header Scroll
    $(window).scroll(function () {
        if ($(window).scrollTop() >= 60) {
            $("header").addClass("fixed-header");
        } else {
            $("header").removeClass("fixed-header");
        }
    });


    // Featured Owl Carousel
    if ($.fn.owlCarousel) {
        $('.featured-projects-slider .owl-carousel').owlCarousel({
            center: true,
            loop: true,
            margin: 30,
            nav: false,
            dots: false,
            autoplay: true,
            autoplayTimeout: 5000,
            autoplayHoverPause: false,
            responsive: {
                0: {
                    items: 1
                },
                600: {
                    items: 2
                },
                1000: {
                    items: 3
                },
                1200: {
                    items: 4
                }
            }
        });
    }




    // Count (safe numeric parsing — prevents NaN on commas, "+", or "—" placeholders)
    window.hzsitdAnimateCounter = function ($el, targetVal) {
        var raw = targetVal !== undefined ? String(targetVal) : ($el.attr('data-target') || $el.text() || '');
        var digits = raw.replace(/[^0-9]/g, '');
        if (!digits) {
            return;
        }
        var target = parseInt(digits, 10);
        if (isNaN(target)) {
            return;
        }
        $el.prop('Counter', 0).stop(true).animate({
            Counter: target
        }, {
            duration: 900,
            easing: 'swing',
            step: function (now) {
                $(this).text(Math.ceil(now).toLocaleString());
            },
            complete: function () {
                $(this).text(target.toLocaleString());
            }
        });
    };

    $('.count').each(function () {
        var text = ($(this).text() || '').trim();
        if (!text || text === '—' || text === '-') {
            return;
        }
        window.hzsitdAnimateCounter($(this));
    });


    // ScrollToTop
    function scrollToTop() {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    }

    const btn = document.getElementById("scrollToTopBtn");
    btn.addEventListener("click", scrollToTop);

    window.onscroll = function () {
        const btn = document.getElementById("scrollToTopBtn");
        if (document.documentElement.scrollTop > 100 || document.body.scrollTop > 100) {
            btn.style.display = "flex";
        } else {
            btn.style.display = "none";
        }
    };


    // Aos
	AOS.init({
		once: true,
	});

});

