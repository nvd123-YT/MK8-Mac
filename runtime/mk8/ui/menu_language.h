#pragma once
#include <stdlib.h>
#include <string.h>

typedef enum { MK8_MENU_EN, MK8_MENU_ES } Mk8MenuLanguage;

static inline Mk8MenuLanguage mk8_menu_language(void) {
    const char *code = getenv("MK8_SETTINGS_LANGUAGE");
    if (code && !strcmp(code, "es")) return MK8_MENU_ES;
    return MK8_MENU_EN;
}

static inline const char *mk8_menu_text(Mk8MenuLanguage language, const char *en, const char *es) {
    return language == MK8_MENU_ES ? es : en;
}

typedef struct { const char *en, *es; } Mk8MenuLabel;
static inline const char *mk8_menu_label(Mk8MenuLanguage language, Mk8MenuLabel label) {
    return mk8_menu_text(language, label.en, label.es);
}

static inline const char *const *mk8_theme_labels(Mk8MenuLanguage language) {
    static const char *const labels[][4]={
        {"Native","Neon","Glacier","Ember"}, {"Nativo","Neón","Glaciar","Ascua"}
    };
    return labels[language];
}
static const Mk8MenuLabel mk8_theme_title={"Menu theme","Tema del menú"};
static const Mk8MenuLabel mk8_theme_help={"Changes the menu and notifications.","Cambia el menú y las notificaciones."};

enum Mk8MenuPage { MENU_PLAY, MENU_NEXTENDO, MENU_SOCIAL, MENU_SETTINGS, MENU_EXIT, MENU_PAGE_COUNT };
static const Mk8MenuLabel mk8_menu_pages[MENU_PAGE_COUNT] = {
    {"Play","Jugar"}, {"Nextendo","Nextendo"}, {"Social","Social"},
    {"Settings","Ajustes"}, {"Quit","Salir"}
};
enum { HOME_PLAY, HOME_NEXTENDO, HOME_SETTINGS, HOME_EXIT, HOME_COUNT };
static const enum Mk8MenuPage mk8_home_pages[HOME_COUNT]={MENU_PLAY,MENU_NEXTENDO,MENU_SETTINGS,MENU_EXIT};
static inline unsigned mk8_home_row(int page) {
    if (page==MENU_EXIT) return HOME_EXIT;
    return page==MENU_SETTINGS ? HOME_SETTINGS : page==MENU_PLAY ? HOME_PLAY : HOME_NEXTENDO;
}
static const Mk8MenuLabel mk8_nx_views[]={{"Rooms","Salas"},{"Friends","Amigos"}};

enum Mk8MenuGroup { MENU_QUICK, MENU_VIDEO, MENU_AUDIO, MENU_CONTROLS, MENU_ACCOUNT, MENU_MODS,
    MENU_SETTINGS_GROUP_COUNT, MENU_QUIT=MENU_SETTINGS_GROUP_COUNT };
static const Mk8MenuLabel mk8_menu_groups[MENU_SETTINGS_GROUP_COUNT] = {
    {"Quick settings","Ajustes rápidos"}, {"Video","Vídeo"}, {"Audio","Audio"},
    {"Controls","Controles"}, {"Account","Cuenta"}, {"Mods","Mods"}
};

static inline const char *mk8_menu_save_error(void) {
    return mk8_menu_text(mk8_menu_language(),
        "Settings could not be saved. Check the settings folder, then reopen the Menu and close it to retry.",
        "No se pudieron guardar los ajustes. Comprueba la carpeta de configuración y vuelve a abrir y cerrar el Menú para reintentar.");
}
