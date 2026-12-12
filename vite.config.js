export default {
  build: { target: "es2022" },
  server: {
    fs: {
      deny: [
        "**/.env*",
        "**/.dev.vars*",
        "**/*.{pem,crt,key}",
        "**/.git/**",
        "**/*.local.*",
      ],
    },
  },
};
