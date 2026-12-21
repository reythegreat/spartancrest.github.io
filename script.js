const properties = [
  {name:"Modern Family Residence",type:"house",location:"Tacloban City, Leyte",price:"₱ 4,850,000",details:"3 Bedrooms • 2 Bathrooms • Residential"},
  {name:"Prime Residential Lot",type:"lot",location:"Palo, Leyte",price:"₱ 2,400,000",details:"300 sqm • Road Access • Residential"},
  {name:"City Condo Investment",type:"condo",location:"Metro Manila",price:"₱ 6,900,000",details:"2 Bedrooms • Amenities • Investment"},
  {name:"Commercial Property",type:"commercial",location:"Tacloban City, Leyte",price:"₱ 12,500,000",details:"Prime Location • Commercial • High Visibility"},
  {name:"Elegant Suburban Home",type:"house",location:"Ormoc City, Leyte",price:"₱ 7,250,000",details:"4 Bedrooms • 3 Bathrooms • Garage"},
  {name:"Estate Development Lot",type:"lot",location:"Eastern Visayas",price:"₱ 3,800,000",details:"500 sqm • Corner Lot • Development Potential"}
];

const grid = document.getElementById("propertyGrid");
const search = document.getElementById("search");
const typeFilter = document.getElementById("typeFilter");
const noResults = document.getElementById("noResults");

function renderProperties(){
  const q = search.value.toLowerCase().trim();
  const type = typeFilter.value;
  const matches = properties.filter(p =>
    (type === "all" || p.type === type) &&
    [p.name,p.location,p.details,p.type].join(" ").toLowerCase().includes(q)
  );
  grid.innerHTML = matches.map(p => `
    <article class="property-card">
      <div class="property-img">PROPERTY PHOTO</div>
      <div class="property-body">
        <div class="tag">${p.type.toUpperCase()}</div>
        <h3>${p.name}</h3>
        <div class="location">📍 ${p.location}</div>
        <div class="price">${p.price}</div>
        <div class="details">${p.details}</div>
      </div>
    </article>`).join("");
  noResults.hidden = matches.length !== 0;
}
search.addEventListener("input", renderProperties);
typeFilter.addEventListener("change", renderProperties);
renderProperties();

document.getElementById("contactForm").addEventListener("submit", e => {
  e.preventDefault();
  document.getElementById("formMessage").textContent =
    "Thank you! Your inquiry is ready to be connected to your email service.";
  e.target.reset();
});

const sidebar = document.getElementById("sidebar");
document.getElementById("menuBtn").addEventListener("click",()=>sidebar.classList.toggle("open"));
document.querySelectorAll(".nav-link").forEach(link =>
  link.addEventListener("click",()=>sidebar.classList.remove("open"))
);

// AUTOMATIC ACTIVE PAGE DETECTION

const currentPage = window.location.pathname
    .split("/")
    .pop()
    .toLowerCase() || "index.html";

sidebar.querySelectorAll(".nav-link").forEach(link => {

    const linkPage = link.getAttribute("href")
        .split("/")
        .pop()
        .toLowerCase();

    link.classList.remove("active");
    link.removeAttribute("aria-current");

    if (linkPage === currentPage) {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
    }

});
