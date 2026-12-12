@echo off
cd /d "%~dp0"
echo Objavljujem sajt na Vercel...
call vercel --prod --yes
echo.
echo Gotovo. Adresa sajta je u redu iznad koji pocinje sa "Production:" ili "Aliased:".
pause
