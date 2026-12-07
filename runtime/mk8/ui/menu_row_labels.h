#pragma once
#include "menu_language.h"

typedef struct { int group; Mk8MenuLabel label,tip; } Mk8StockRowLabel;
static const Mk8MenuLabel mk8_progress_warning={"Unsaved progress will be lost.","Se perderá el progreso sin guardar."};
static const Mk8StockRowLabel mk8_stock_labels[]={
    {MENU_QUIT, {"Restart the Game","Reiniciar el juego"},mk8_progress_warning},
    {MENU_QUIT, {"Quit to Start Screen","Volver a la pantalla inicial"},mk8_progress_warning},
    {MENU_QUIT, {"Quit to Desktop","Salir del juego"},mk8_progress_warning},
    {MENU_QUIT, {"Yes, restart the game","Sí, reiniciar"},mk8_progress_warning},
    {MENU_QUIT, {"Yes, quit to Start Screen","Sí, volver al inicio"},mk8_progress_warning},
    {MENU_QUIT, {"Yes, quit to Desktop","Sí, salir del juego"},mk8_progress_warning},
    {MENU_QUIT, {"Cancel","Cancelar"},{"Keep playing.","Seguir jugando."}},
    {MENU_ACCOUNT, {"Online backend","Servicio en línea"},{"Applies after a restart.","Reinicia el juego para aplicar."}},
    {MENU_ACCOUNT, {"Restart the game now","Reiniciar el juego ahora"},mk8_progress_warning},
    {MENU_ACCOUNT, {"Nextendo account","Cuenta Nextendo"},{}},  // Keep service errors.
    {MENU_ACCOUNT, {"Cancel sign-in","Cancelar inicio de sesión"},{"Stop waiting for browser sign-in.","Dejar de esperar al navegador."}},
    {MENU_ACCOUNT, {"Sign out","Cerrar sesión"},{"Sign out of this device.","Cerrar sesión en este dispositivo."}},
    {MENU_MODS, {"Show","Mostrar"},{"Choose a mod list.","Elige una lista de mods."}},
    {MENU_MODS, {"Search installed","Buscar instalados"},{"Filter by name, author or category.","Filtra por nombre, autor o categoría."}},
    {MENU_MODS, {"Restart the game to apply","Reiniciar para aplicar"},mk8_progress_warning},
    {MENU_MODS, {"Load earlier","Cargar antes"},{"Move one place earlier.","Sube una posición."}},
    {MENU_MODS, {"Load later","Cargar después"},{"Move one place later.","Baja una posición."}},
    {MENU_MODS, {"Remove","Eliminar"},{"Remove the mod from this device.","Eliminar el mod de este dispositivo."}},
    {MENU_MODS, {"Yes, remove it","Sí, eliminar"},{"Delete this mod from this device.","Borrar este mod de este dispositivo."}},
    {MENU_MODS, {"Cancel","Cancelar"},{"Keep the mod installed.","Conservar el mod instalado."}},
};
