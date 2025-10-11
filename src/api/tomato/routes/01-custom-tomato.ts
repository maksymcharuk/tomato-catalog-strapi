export default {
  routes: [
    {
      method: "POST",
      path: "/tomatoes/import",
      handler: "tomato.importFromGoogleSheet",
    },
    {
      method: "GET",
      path: "/tomatoes/labels/:id",
      handler: "tomato.label",
    },
    {
      method: "GET",
      path: "/tomatoes/labels",
      handler: "tomato.label",
    },
  ],
};
