
(() => {

    let socket = null;

    let connectedSessionId = null;

    let isConnecting = false;

    // ========================================
    // DISCONNECT CUSTOMER SOCKET
    // ========================================

    function disconnectRealtime() {

        if (socket) {

            socket.removeAllListeners();

            socket.disconnect();

            socket = null;

        }

        connectedSessionId = null;

    }

    // ========================================
    // CONNECT AUTHENTICATED CUSTOMER
    // ========================================

    async function synchronizeConnection() {

        if (
            isConnecting ||
            typeof io !== "function"
        ) {
            return;
        }

        isConnecting = true;

        try {

            const session =
                await refreshDiningSession();

            if (!session) {

                disconnectRealtime();

                return;

            }

            if (
                socket &&
                connectedSessionId === session.id
            ) {

                if (!socket.active &&
                    !socket.connected) {

                    socket.connect();

                }

                return;

            }

            disconnectRealtime();

            connectedSessionId = session.id;

            socket = io({

                path: "/api/staff/socket.io",

                auth: {
                    mode: "customer"
                },

                reconnection: true,

                reconnectionDelay: 1000,

                reconnectionDelayMax: 5000

            });


            socket.on("connect", () => {
                document.dispatchEvent(
                    new CustomEvent(
                        "xing:reconnected"
                    )
                );
            });


            socket.on("order:updated", () => {
                document.dispatchEvent(
                    new CustomEvent(
                        "xing:order-updated"
                    )
                );
            });

            socket.on("menu:updated", () => {
                document.dispatchEvent(
                    new CustomEvent(
                        "xing:menu-updated"
                    )
                );
            });

            socket.on(
                "staff_request:updated",
                () => {
                    document.dispatchEvent(
                        new CustomEvent(
                            "xing:request-updated"
                        )
                    );
                }
            );


            socket.on("disconnect", reason => {
                if (
                    reason === "io server disconnect"
                ) {
                    synchronizeConnection();
                }
            });


            socket.on("connect_error", error => {
                if (
                    error.data?.code ===
                    "UNAUTHORIZED"
                ) {
                    disconnectRealtime();
                }
            });

        } catch (error) {
            console.error(
                "Customer realtime error:",
                error
            );

        } finally {
            isConnecting = false;
        }

    }

    // ========================================
    // INITIAL CONNECTION
    // ========================================

    synchronizeConnection();

    // Recheck when a customer joins a table
    // or when their dining session changes.

    document.addEventListener(
        "xing:session-changed",
        synchronizeConnection
    );

    document.addEventListener(
        "visibilitychange",
        () => {

            if (!document.hidden) {

                synchronizeConnection();
            }

        }
    );

    setInterval(() => {

        if (!document.hidden) {

            synchronizeConnection();
        }

    }, 15000);

})();
