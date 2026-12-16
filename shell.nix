# Dev shell (direnv: `use nix` in .envrc): Node 24, nixpkgs' Playwright browsers, ffmpeg for the detection bench.
# Playwright's downloaded browsers do not run on NixOS: @playwright/test is pinned to the nixpkgs version.
{ pkgs ? import <nixpkgs> { } }:

pkgs.mkShell {
  packages = [ pkgs.nodejs_24 pkgs.ffmpeg ];

  PLAYWRIGHT_BROWSERS_PATH = pkgs.playwright-driver.browsers;
  PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "true";

  shellHook = ''
    pinned=$(grep -oP '"@playwright/test": "\K[^"]+' package.json)
    if [ "$pinned" != "${pkgs.playwright-driver.version}" ]; then
      echo "warning: @playwright/test is $pinned in package.json, nixpkgs has ${pkgs.playwright-driver.version}: pin it to match" >&2
    fi
  '';
}
