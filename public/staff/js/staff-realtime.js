
(() => {

    let socket = null;

    let refreshTimer = null;

    let needsRefresh = false;

    let isRefreshing = false;

    let soundEnabled = false;

    let audioContext = null;

    // ========================================
    // CONNECTION INDICATOR
    // ========================================

    function updateConnectionStatus(connected) {

        const indicator =
            document.querySelector(
                ".connection-status"
            );

        if (!indicator) {
            return;
        }

        indicator.classList.toggle(
            "offline",
            !connected
        );

        indicator.innerHTML = `

            <span class="connection-dot"></span>

            ${connected
                ? "Live Connection"
                : "Reconnecting..."}

        `;

    }

    // ========================================
    // REFRESH DASHBOARD DATA
    // ========================================

    async function refreshLiveDashboard() {

        if (!currentStaff) {
            return;
        }

        needsRefresh = true;

        if (
            isRefreshing ||
            isManagingAccessCode ||
            isUpdatingOrder ||
            isUpdatingStaffRequest ||
            isLoadingTables ||
            isLoadingStaffOrders ||
            isLoadingStaffRequests ||
            isLoadingManagerMenu ||
            isUpdatingMenuItem ||
            isLoadingAnalytics
        ) {

            scheduleRefresh(300);

            return;

        }

        isRefreshing = true;

        needsRefresh = false;

        try {

            if (currentPage === "reservations") {
                await loadReservations();
            }

            await refreshDashboardData();

            if (currentPage === "orders") {

                await loadStaffOrders();
            }
            if (currentPage === "requests") {

                await loadStaffRequests();
            }
            if (currentPage === "payments") {

                await loadStaffRequests();
            }
            if (
                currentPage === "menu" &&
                currentStaff?.role === "manager"
            ) {
                await loadManagerMenu();
            }
            if (
                currentPage === "analytics" &&
                currentStaff?.role === "manager"
            ) {

                await loadAnalytics();

            }

        } catch (error) {

            handleStaffError(error);

        } finally {

            isRefreshing = false;

            if (needsRefresh) {

                scheduleRefresh();

            }

        }

    }

    // Group multiple notifications into
    // one dashboard refresh.

    function scheduleRefresh(delay = 200) {

        clearTimeout(refreshTimer);

        refreshTimer = setTimeout(

            refreshLiveDashboard,

            delay

        );

    }

    // ========================================
    // NOTIFICATION SOUND
    // ========================================

    function playNotification() {

        if (
            !soundEnabled ||
            !audioContext ||
            audioContext.state !== "running"
        ) {
            return;
        }

        try {

            const oscillator =
                audioContext.createOscillator();

            const gain =
                audioContext.createGain();

            const now =
                audioContext.currentTime;

            oscillator.type = "sine";

            oscillator.frequency.setValueAtTime(
                880,
                now
            );

            oscillator.frequency.setValueAtTime(
                1174,
                now + 0.12
            );

            gain.gain.setValueAtTime(
                0.001,
                now
            );

            gain.gain.exponentialRampToValueAtTime(
                0.12,
                now + 0.03
            );

            gain.gain.exponentialRampToValueAtTime(
                0.001,
                now + 0.35
            );

            oscillator.connect(gain);

            gain.connect(
                audioContext.destination
            );

            oscillator.start(now);

            oscillator.stop(now + 0.36);

        } catch (error) {

            console.error(error);

        }

    }

    // ========================================
    // ENABLE / DISABLE SOUND
    // ========================================

    async function toggleNotificationSound() {

        try {

            if (!soundEnabled) {

                const AudioContextClass =
                    window.AudioContext ||
                    window.webkitAudioContext;

                if (!AudioContextClass) {

                    throw new Error(
                        "Audio is not supported."
                    );

                }

                if (!audioContext) {

                    audioContext =
                        new AudioContextClass();

                }

                await audioContext.resume();

                soundEnabled = true;

                playNotification();

            } else {

                soundEnabled = false;

            }
            const button =
                document.getElementById(
                    "staff-sound-toggle"
                );

            button.textContent = soundEnabled

                ? "Sound On"

                : "Sound Off";

            button.setAttribute(
                "aria-pressed",
                String(soundEnabled)
            );

        } catch (error) {

            showDashboardMessage(
                error.message,
                true
            );

        }

    }
    // ========================================
    // CONNECT STAFF SOCKET
    // ========================================

    window.connectStaffRealtime = function () {

        if (socket || typeof io !== "function") {
            return;
        }

        updateConnectionStatus(false);

        socket = io({

            path: "/api/staff/socket.io",

            auth: {
                mode: "staff"
            },

            reconnection: true,

            reconnectionDelay: 1000,

            reconnectionDelayMax: 5000

        });


        socket.on("connect", () => {

            updateConnectionStatus(true);

            scheduleRefresh();

        });

        socket.on("reservation:new", () => {
            playNotification();
            showDashboardMessage("A new table reservation has arrived.");

            if (currentPage === "reservations") {
                loadReservations();
            }
        });

        socket.on("reservation:updated", () => {
            if (currentPage === "reservations") {
                loadReservations();
            }
        });

        socket.on("disconnect", async reason => {

            updateConnectionStatus(false);

            if (reason === "io server disconnect") {

                try {

                    const staff =
                        await getCurrentStaff();

                    if (!staff) {

                        window.location.replace(
                            "/staff/login.html"
                        );

                        return;

                    }

                    socket.connect();

                } catch (error) {

                    handleStaffError(error);

                }

            }

        });

        socket.on("connect_error", async error => {

            updateConnectionStatus(false);

            if (
                error.data?.code === "UNAUTHORIZED"
            ) {

                window.location.replace(
                    "/staff/login.html"
                );

            }

        });

        // New customer order

        socket.on("order:new", () => {

            playNotification();

            showDashboardMessage(
                "A new customer order has arrived."
            );

            scheduleRefresh();

        });

        // Order status change

        socket.on("order:updated", () => {

            scheduleRefresh();

        });

        // New assistance request

        socket.on("staff_request:new", () => {

            playNotification();

            showDashboardMessage(
                "A customer is requesting assistance."
            );

            scheduleRefresh();

        });

        socket.on(
            "staff_request:updated",
            scheduleRefresh.bind(null, 200)
        );


        // Table status change

        socket.on("table:updated", () => {

            scheduleRefresh();

        });

        // Payment completed

        socket.on("payment:completed", () => {

            showDashboardMessage(
                "A customer has completed payment."
            );

            scheduleRefresh();

        });

        socket.on("menu:updated", () => {

            scheduleRefresh();

        });

    };

    // ========================================
    // SOUND BUTTON
    // ========================================

    document.getElementById(
        "staff-sound-toggle"
    )?.addEventListener(

        "click",

        toggleNotificationSound

    );

    // Refresh after returning to the tab.

    document.addEventListener(
        "visibilitychange",
        () => {

            if (!document.hidden && currentStaff) {

                scheduleRefresh();

            }

        }
    );

    // Fallback synchronization for missed
    // events or temporary network issues.

    setInterval(() => {

        if (
            currentStaff &&
            !document.hidden
        ) {

            scheduleRefresh();

        }

    }, 30000);

})();
