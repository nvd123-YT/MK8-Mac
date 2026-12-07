#pragma once
#include "menu_language.h"

static const Mk8MenuLabel mk8_nx_account={"Nextendo Account","Cuenta de Nextendo"};
static const Mk8MenuLabel mk8_nx_players={"Players","Jugadores"};
static const Mk8MenuLabel mk8_nx_status={"Status","Estado"};
static const Mk8MenuLabel mk8_nx_mode={"Mode","Modo"};
static const Mk8MenuLabel mk8_nx_room={"Nextendo room","Sala de Nextendo"};
static const Mk8MenuLabel mk8_nx_current_room={"Your current room","Tu sala actual"};
static const Mk8MenuLabel mk8_nx_empty={"No rooms are listed right now.","No hay salas en la lista."};
static const Mk8MenuLabel mk8_nx_no_current_room={"You haven't joined a room yet.","Todavía no te has unido a una sala."};
static const Mk8MenuLabel mk8_nx_loading={"Updating Nextendo data...","Actualizando datos de Nextendo..."};
static const Mk8MenuLabel mk8_nx_online_play={"To join a race, select Online Play.","Para correr, elige Juego en línea."};
static const Mk8MenuLabel mk8_nx_check_account={"Check your account connection.","Comprueba la conexión de tu cuenta."};
static const Mk8MenuLabel mk8_nx_launcher_signin={"Choose Play on Nextendo in the launcher, then sign in through your browser.","Selecciona Jugar en Nextendo en el lanzador e inicia sesión en el navegador."};
static const Mk8MenuLabel mk8_nx_refresh_interval={"Data refreshes every 30 seconds.","Los datos se actualizan cada 30 s."};

static const Mk8MenuLabel mk8_nx_friends_empty={"Your friends list is empty.","Tu lista de amigos está vacía."};
static const Mk8MenuLabel mk8_nx_invites_unavailable={"Invites and joining are unavailable.","Invitaciones y acceso no disponibles."};

static inline const char *mk8_nx_presence(Mk8MenuLanguage lang,int presence) {
    switch(presence) {
    case 0: return mk8_menu_text(lang, "Offline", "Sin conexión");
    case 1: return mk8_menu_text(lang, "Online", "En línea");
    case 2: return mk8_menu_text(lang, "Playing", "Jugando");
    default: return mk8_menu_text(lang, "Unknown", "Desconocida");
    }
}

static inline const char *mk8_nx_service_error(Mk8MenuLanguage lang,int status) {
    switch (status) {
    case 401: return mk8_menu_text(lang, "Session expired. Sign in again.", "Tu sesión caducó. Vuelve a entrar.");
    case 403: return mk8_menu_text(lang, "Allow friends access in Nextendo.", "Permite el acceso a amigos en Nextendo.");
    case 429: return mk8_menu_text(lang, "Too many requests. Wait and retry.", "Muchas solicitudes. Espera y reintenta.");
    case 200: return mk8_menu_text(lang, "Unexpected service response.", "Respuesta inesperada del servicio.");
    default: return mk8_menu_text(lang, "Service unreachable. Try again.", "Servicio inaccesible. Vuelve a intentar.");
    }
}
