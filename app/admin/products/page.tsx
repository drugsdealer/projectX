"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import ImageKitUploadField from "@/components/admin/ImageKitUploadField";
import {
  BRAND_SIZE_AUDIENCES,
  getBrandSizeChartAudience,
  getBrandSizeChartCategory,
  getPrimarySizeLabels,
  inferBrandSizeCategory,
  parseBrandSizeChart,
  type BrandSizeAudienceKey,
} from "@/lib/brandSizeCharts";

type Category = { id: number; name: string; slug: string };
type Brand = { id: number; name: string; slug: string; styleNotes?: string | null; sizeChart?: string | null };
type Subcategory = { id: number; name: string; slug: string; categoryId: number };
type Size = { id: number; name: string };
type SizeCl = { id: number; name: string };
type Color = { id: number; name: string };

type SizeGroup = {
  id: string;
  price: string;
  sizeIds: number[];
  sizeClIds: number[];
  sizeLabels: string[];
};

type EditForm = {
  name: string;
  price: string;
  oldPrice: string;
  noBoxPrice: string;
  modelKey: string;
  discountMode: boolean; // true = show old price as crossed out
  imageUrl: string;
  galleryText: string;
  description: string;
  categoryId: string;
  subcategory: string;
  brandId: string;
  colorId: string;
  gender: string;
  badge: string;
  premium: boolean;
  material: string;
  features: string;
  styleNotes: string;
  widthCm: string;
  heightCm: string;
  depthCm: string;
  article: string;
  fragranceTop: string;
  fragranceMiddle: string;
  fragranceBase: string;
  fragranceSillage: string;
  fragranceWearTime: string;
  fragranceSeason: string;
};

// Цена по объёму флакона (парфюм)
type PerfumeVariantRow = {
  id: string;
  volumeMl: string;
  price: string;
  oldPrice: string;
};

const newVariantRow = (): PerfumeVariantRow => ({
  id: Math.random().toString(36).slice(2),
  volumeMl: "",
  price: "",
  oldPrice: "",
});

// Готовит варианты объёма к отправке: только заполненные строки (объём + цена).
function serializeVariants(rows: PerfumeVariantRow[]) {
  return rows
    .map((r) => ({
      volumeMl: Number(r.volumeMl),
      price: Number(r.price),
      oldPrice: r.oldPrice ? Number(r.oldPrice) : null,
    }))
    .filter((r) => Number.isFinite(r.volumeMl) && r.volumeMl > 0 && Number.isFinite(r.price) && r.price > 0);
}

const SUBCATEGORY_OPTIONS: { slug: string; label: string }[] = [
  { slug: 'sneakers', label: 'Кроссовки' },
  { slug: 'boots', label: 'Ботинки' },
  { slug: 'loafers', label: 'Лоферы' },
  { slug: 'sandals', label: 'Сандалии' },
  { slug: 'tshirts', label: 'Футболки' },
  { slug: 'hoodies', label: 'Худи' },
  { slug: 'sweatshirts', label: 'Свитшоты' },
  { slug: 'sweaters', label: 'Свитеры' },
  { slug: 'cardigans', label: 'Кардиганы' },
  { slug: 'shirts', label: 'Рубашки' },
  { slug: 'polo', label: 'Поло' },
  { slug: 'jackets', label: 'Куртки' },
  { slug: 'coats', label: 'Пальто' },
  { slug: 'parkas', label: 'Парки' },
  { slug: 'vests', label: 'Жилеты' },
  { slug: 'jeans', label: 'Джинсы' },
  { slug: 'pants', label: 'Брюки' },
  { slug: 'shorts', label: 'Шорты' },
  { slug: 'tracksuits', label: 'Спортивные костюмы' },
  { slug: 'dresses', label: 'Платья' },
  { slug: 'skirts', label: 'Юбки' },
  { slug: 'suits', label: 'Костюмы' },
  { slug: 'bags', label: 'Сумки' },
  { slug: 'totes', label: 'Сумки тоут' },
  { slug: 'shoulderbags', label: 'Сумки через плечо' },
  { slug: 'crossbodybags', label: 'Кроссбоди' },
  { slug: 'hobobags', label: 'Хобо' },
  { slug: 'bucketbags', label: 'Бакет' },
  { slug: 'handbags', label: 'Сумки в руки' },
  { slug: 'minibags', label: 'Мини-сумки' },
  { slug: 'backpacks', label: 'Рюкзаки' },
  { slug: 'travelbags', label: 'Дорожные сумки' },
  { slug: 'waistbags', label: 'Поясные сумки' },
  { slug: 'clutches', label: 'Клатчи' },
  { slug: 'cardholders', label: 'Кардхолдеры' },
  { slug: 'wallets', label: 'Кошельки' },
  { slug: 'belts', label: 'Ремни' },
  { slug: 'glasses', label: 'Очки' },
  { slug: 'watches', label: 'Часы' },
  { slug: 'rings', label: 'Кольца' },
  { slug: 'earrings', label: 'Серьги' },
  { slug: 'bracelets', label: 'Браслеты' },
  { slug: 'necklaces', label: 'Колье/Цепочки' },
  { slug: 'keychains', label: 'Брелоки' },
  { slug: 'scarves', label: 'Шарфы' },
  { slug: 'gloves', label: 'Перчатки' },
  { slug: 'socks', label: 'Носки' },
  { slug: 'caps', label: 'Кепки' },
  { slug: 'beanies', label: 'Шапки' },
  { slug: 'hats', label: 'Панамы/Шляпы' },
  { slug: 'advent', label: 'Адвент-календари' },
  { slug: 'fragrances', label: 'Парфюмерия (общее)' },
  { slug: 'parfum', label: 'Духи (Extrait de Parfum)' },
  { slug: 'eau-de-parfum', label: 'Парфюмерная вода' },
  { slug: 'eau-de-toilette', label: 'Туалетная вода' },
  { slug: 'eau-de-cologne', label: 'Одеколон' },
  { slug: 'body-mist', label: 'Дымка / Мист' },
  { slug: 'aftershave', label: 'Лосьон после бритья' },
];

// Подкатегории, созданные в блоке «Добавить подкатегорию» (из базы), показываем первыми —
// только для выбранной категории. Ниже — стандартный список. Если у товара сохранена подкатегория,
// которой нет ни там, ни там, добавляем её отдельной строкой, чтобы она не «пропадала» из списка.
function SubcategoryOptions({
  categoryId,
  subcategories,
  current,
}: {
  categoryId: string;
  subcategories: Subcategory[];
  current: string;
}) {
  const catId = Number(categoryId);
  const own = categoryId && Number.isFinite(catId) ? subcategories.filter((s) => s.categoryId === catId) : [];
  const known = new Set([...own.map((s) => s.slug), ...SUBCATEGORY_OPTIONS.map((s) => s.slug)]);
  const value = current.trim().toLowerCase();
  return (
    <>
      <option value="">Подкатегория</option>
      {value && !known.has(value) && <option value={value}>{value}</option>}
      {own.length > 0 && (
        <optgroup label="Подкатегории этой категории">
          {own.map((s) => <option key={`db-${s.id}`} value={s.slug}>{s.name}</option>)}
        </optgroup>
      )}
      <optgroup label="Стандартные">
        {SUBCATEGORY_OPTIONS.filter((s) => !own.some((o) => o.slug === s.slug)).map((s) => (
          <option key={s.slug} value={s.slug}>{s.label}</option>
        ))}
      </optgroup>
    </>
  );
}

const FRAGRANCE_SLUGS = new Set([
  'fragrances', 'parfum', 'eau-de-parfum', 'eau-de-toilette',
  'eau-de-cologne', 'body-mist', 'aftershave',
]);

const emptyEditForm = (): EditForm => ({
  name: "",
  price: "",
  oldPrice: "",
  noBoxPrice: "",
  modelKey: "",
  discountMode: false,
  imageUrl: "",
  galleryText: "",
  description: "",
  categoryId: "",
  subcategory: "",
  brandId: "",
  colorId: "",
  gender: "",
  badge: "",
  premium: false,
  material: "",
  features: "",
  styleNotes: "",
  widthCm: "",
  heightCm: "",
  depthCm: "",
  article: "",
  fragranceTop: "",
  fragranceMiddle: "",
  fragranceBase: "",
  fragranceSillage: "",
  fragranceWearTime: "",
  fragranceSeason: "",
});

const newGroup = (): SizeGroup => ({
  id: Math.random().toString(36).slice(2),
  price: "",
  sizeIds: [],
  sizeClIds: [],
  sizeLabels: [],
});

const inputCls = "w-full rounded-xl border border-black/10 px-3 py-2 text-sm";
const btnPrimary =
  "rounded-full bg-black text-white px-5 py-2 text-sm font-semibold hover:opacity-90 transition disabled:opacity-50";
const btnSecondary =
  "rounded-full border border-black/10 px-4 py-2 text-xs font-semibold hover:bg-black hover:text-white transition";

export default function AdminProductsPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [sizes, setSizes] = useState<Size[]>([]);
  const [sizeCls, setSizeCls] = useState<SizeCl[]>([]);
  const [colors, setColors] = useState<Color[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [subcategoriesEnabled, setSubcategoriesEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [catalogMsg, setCatalogMsg] = useState<string | null>(null);

  // Create form state
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState("");
  const [subcategorySlug, setSubcategorySlug] = useState("");
  const [brandId, setBrandId] = useState("");
  const [brandSizeAudience, setBrandSizeAudience] = useState<BrandSizeAudienceKey>("all");
  const [colorId, setColorId] = useState("");
  const [gender, setGender] = useState("");
  const [description, setDescription] = useState("");
  const [sizeType, setSizeType] = useState<"NONE" | "SHOE" | "CLOTH">("NONE");
  const [shoeGroups, setShoeGroups] = useState<SizeGroup[]>([newGroup()]);
  const [clothGroups, setClothGroups] = useState<SizeGroup[]>([newGroup()]);
  const [customSizeInputs, setCustomSizeInputs] = useState<Record<string, string>>({});
  const [premium, setPremium] = useState(false);
  const [badge, setBadge] = useState("");
  const [galleryText, setGalleryText] = useState("");
  const [material, setMaterial] = useState("");
  const [features, setFeatures] = useState("");
  const [styleNotes, setStyleNotes] = useState("");
  const [widthCm, setWidthCm] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [depthCm, setDepthCm] = useState("");
  const [article, setArticle] = useState("");
  const [modelKey, setModelKey] = useState("");
  const [noBoxPrice, setNoBoxPrice] = useState("");
  const [fragranceTop, setFragranceTop] = useState("");
  const [fragranceMiddle, setFragranceMiddle] = useState("");
  const [fragranceBase, setFragranceBase] = useState("");
  const [fragranceSillage, setFragranceSillage] = useState("");
  const [fragranceWearTime, setFragranceWearTime] = useState("");
  const [fragranceSeason, setFragranceSeason] = useState("");
  const [perfumeVariants, setPerfumeVariants] = useState<PerfumeVariantRow[]>([newVariantRow()]);
  const [editPerfumeVariants, setEditPerfumeVariants] = useState<PerfumeVariantRow[]>([]);

  const [collabBrandIds, setCollabBrandIds] = useState<number[]>([]);
  const [collabSearch, setCollabSearch] = useState("");
  const [customFeatures, setCustomFeatures] = useState<{label: string; value: string}[]>([]);
  const [editCustomFeatures, setEditCustomFeatures] = useState<{label: string; value: string}[]>([]);
  const [editCollabBrandIds, setEditCollabBrandIds] = useState<number[]>([]);
  const [editCollabSearch, setEditCollabSearch] = useState("");

  const [newBrand, setNewBrand] = useState("");
  const [newBrandLogo, setNewBrandLogo] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newSubcategory, setNewSubcategory] = useState("");
  const [newSubcategoryCategoryId, setNewSubcategoryCategoryId] = useState("");
  const [newColor, setNewColor] = useState("");

  // Edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<EditForm>(emptyEditForm());
  const [savingEdit, setSavingEdit] = useState(false);

  const authGuardOrData = useCallback(async (res: Response) => {
    const data = await res.json().catch(() => ({} as any));
    if (res.status === 403 && data?.message === "2FA required") {
      router.replace("/admin/2fa");
      throw new Error("Требуется повторное подтверждение 2FA");
    }
    return data;
  }, [router]);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setMsg(null);
    try {
      const [catalogRes, productsRes] = await Promise.all([
        fetch("/api/admin/catalog", { cache: "no-store" }),
        fetch("/api/admin/products?take=200", { cache: "no-store" }),
      ]);
      const catalogData = await authGuardOrData(catalogRes);
      if (catalogRes.ok && catalogData?.success) {
        setCategories(catalogData.categories || []);
        setBrands(catalogData.brands || []);
        setSubcategories(catalogData.subcategories || []);
        setSizes(catalogData.sizes || []);
        setSizeCls(catalogData.sizeCls || []);
        setColors(catalogData.colors || []);
        setSubcategoriesEnabled(catalogData.subcategoriesEnabled !== false);
      } else {
        throw new Error(catalogData?.message || "Не удалось загрузить каталог");
      }

      const productsData = await authGuardOrData(productsRes);
      if (productsRes.ok && productsData?.success) {
        setProducts(productsData.products || []);
      } else {
        throw new Error(productsData?.message || "Не удалось загрузить товары");
      }
    } catch (e: any) {
      setMsg(e?.message || "Ошибка загрузки админ-панели");
    } finally {
      setLoading(false);
    }
  }, [authGuardOrData]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const isFragrance = useMemo(() => FRAGRANCE_SLUGS.has(subcategorySlug), [subcategorySlug]);
  const isEditFragrance = useMemo(() => FRAGRANCE_SLUGS.has(editForm.subcategory), [editForm.subcategory]);

  const filteredSubcategories = useMemo(() => {
    const catId = Number(categoryId);
    if (!Number.isFinite(catId)) return subcategories;
    return subcategories.filter((s) => s.categoryId === catId);
  }, [categoryId, subcategories]);

  const selectedCategory = useMemo(
    () => categories.find((category) => String(category.id) === String(categoryId)) ?? null,
    [categories, categoryId]
  );

  const selectedBrand = useMemo(
    () => brands.find((brand) => String(brand.id) === String(brandId)) ?? null,
    [brands, brandId]
  );

  const selectedBrandChartRaw = selectedBrand?.sizeChart ?? selectedBrand?.styleNotes ?? "";
  const selectedBrandChart = useMemo(
    () => parseBrandSizeChart(selectedBrandChartRaw),
    [selectedBrandChartRaw]
  );

  const inferredChartCategoryKey = useMemo(
    () =>
      inferBrandSizeCategory({
        categoryName: selectedCategory?.name,
        categorySlug: selectedCategory?.slug,
        subcategory: subcategorySlug,
        sizeType,
      }),
    [selectedCategory?.name, selectedCategory?.slug, sizeType, subcategorySlug]
  );

  const activeBrandChartCategory = useMemo(() => {
    const inferred = getBrandSizeChartCategory(selectedBrandChart, inferredChartCategoryKey);
    if (inferred) return inferred;
    return selectedBrandChart.categories.find((category) => category.audiences.some((audience) => audience.rows.length > 0)) ?? null;
  }, [inferredChartCategoryKey, selectedBrandChart]);

  const activeBrandChartAudience = useMemo(
    () => getBrandSizeChartAudience(activeBrandChartCategory, brandSizeAudience),
    [activeBrandChartCategory, brandSizeAudience]
  );

  const activeBrandSizeLabels = useMemo(
    () => getPrimarySizeLabels(activeBrandChartAudience),
    [activeBrandChartAudience]
  );

  const applyBrandSizeLabels = useCallback(() => {
    if (!activeBrandChartCategory || activeBrandSizeLabels.length === 0) return;
    const targetType = activeBrandChartCategory.key === "shoes" ? "SHOE" : "CLOTH";
    setSizeType(targetType);
    const group = { ...newGroup(), sizeLabels: activeBrandSizeLabels };
    if (targetType === "SHOE") {
      setShoeGroups([group]);
    } else {
      setClothGroups([group]);
    }
  }, [activeBrandChartCategory, activeBrandSizeLabels]);

  useEffect(() => {
    if (!activeBrandChartCategory || activeBrandSizeLabels.length === 0) return;
    const targetType = activeBrandChartCategory.key === "shoes" ? "SHOE" : "CLOTH";
    const targetGroups = targetType === "SHOE" ? shoeGroups : clothGroups;
    const hasManualSizes = targetGroups.some(
      (group) => group.sizeIds.length > 0 || group.sizeClIds.length > 0 || group.sizeLabels.length > 0
    );
    if (hasManualSizes) return;

    setSizeType(targetType);
    const group = { ...newGroup(), sizeLabels: activeBrandSizeLabels };
    if (targetType === "SHOE") {
      setShoeGroups([group]);
    } else {
      setClothGroups([group]);
    }
  }, [activeBrandChartCategory, activeBrandSizeLabels, clothGroups, shoeGroups]);

  const toggleSize = (groupId: string, id: number, type: "shoe" | "cloth") => {
    if (type === "shoe") {
      setShoeGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? { ...g, sizeIds: g.sizeIds.includes(id) ? g.sizeIds.filter((x) => x !== id) : [...g.sizeIds, id] }
            : g
        )
      );
      return;
    }
    setClothGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, sizeClIds: g.sizeClIds.includes(id) ? g.sizeClIds.filter((x) => x !== id) : [...g.sizeClIds, id] }
          : g
      )
    );
  };

  const addCustomSizeLabel = (groupId: string, type: "shoe" | "cloth") => {
    const label = String(customSizeInputs[groupId] || "").trim();
    if (!label) return;
    const update = (group: SizeGroup) =>
      group.id === groupId && !group.sizeLabels.includes(label)
        ? { ...group, sizeLabels: [...group.sizeLabels, label] }
        : group;
    if (type === "shoe") {
      setShoeGroups((prev) => prev.map(update));
    } else {
      setClothGroups((prev) => prev.map(update));
    }
    setCustomSizeInputs((prev) => ({ ...prev, [groupId]: "" }));
  };

  const removeCustomSizeLabel = (groupId: string, label: string, type: "shoe" | "cloth") => {
    const update = (group: SizeGroup) =>
      group.id === groupId
        ? { ...group, sizeLabels: group.sizeLabels.filter((item) => item !== label) }
        : group;
    if (type === "shoe") {
      setShoeGroups((prev) => prev.map(update));
    } else {
      setClothGroups((prev) => prev.map(update));
    }
  };

  // --- Catalog helpers ---
  const addBrand = async () => {
    setCatalogMsg(null);
    try {
      const res = await fetch("/api/admin/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newBrand, logoUrl: newBrandLogo }),
      });
      const data = await authGuardOrData(res);
      if (!res.ok || !data?.success) { setCatalogMsg(data?.message || "Ошибка"); return; }
      setCatalogMsg("Бренд добавлен");
      setNewBrand(""); setNewBrandLogo("");
      await loadCatalog();
    } catch (e: any) { setCatalogMsg(e?.message || "Ошибка"); }
  };

  const addCategory = async () => {
    setCatalogMsg(null);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newCategory }),
      });
      const data = await authGuardOrData(res);
      if (!res.ok || !data?.success) { setCatalogMsg(data?.message || "Ошибка"); return; }
      setCatalogMsg("Категория добавлена");
      setNewCategory("");
      await loadCatalog();
    } catch (e: any) { setCatalogMsg(e?.message || "Ошибка"); }
  };

  const addSubcategory = async () => {
    setCatalogMsg(null);
    try {
      const res = await fetch("/api/admin/subcategories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newSubcategory, categoryId: Number(newSubcategoryCategoryId) }),
      });
      const data = await authGuardOrData(res);
      if (!res.ok || !data?.success) { setCatalogMsg(data?.message || "Ошибка"); return; }
      setCatalogMsg("Подкатегория добавлена");
      setNewSubcategory(""); setNewSubcategoryCategoryId("");
      await loadCatalog();
    } catch (e: any) { setCatalogMsg(e?.message || "Ошибка"); }
  };

  const addColor = async () => {
    setCatalogMsg(null);
    try {
      const res = await fetch("/api/admin/colors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newColor }),
      });
      const data = await authGuardOrData(res);
      if (!res.ok || !data?.success) { setCatalogMsg(data?.message || "Ошибка"); return; }
      setCatalogMsg("Цвет добавлен");
      setNewColor("");
      await loadCatalog();
    } catch (e: any) { setCatalogMsg(e?.message || "Ошибка"); }
  };

  // --- Create product ---
  const submit = async () => {
    setMsg(null);
    if (!name.trim()) { setMsg("Введите название товара"); return; }
    const catId = Number(categoryId);
    if (!Number.isFinite(catId) || catId <= 0) { setMsg("Выберите категорию"); return; }
    const sizeGroups =
      sizeType === "SHOE"
        ? shoeGroups.map((g) => ({ price: Number(g.price), sizeIds: g.sizeIds, sizeLabels: g.sizeLabels }))
        : sizeType === "CLOTH"
          ? clothGroups.map((g) => ({ price: Number(g.price), sizeClIds: g.sizeClIds, sizeLabels: g.sizeLabels }))
          : [];
    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name, price: Number(price), badge: badge || null,
          imageUrl,
          images: galleryText.split("\n").map((l) => l.trim()).filter(Boolean),
          categoryId: catId,
          subcategoryId: subcategoryId ? Number(subcategoryId) : null,
          subcategory: subcategorySlug || null,
          brandId: brandId ? Number(brandId) : null,
          colorId: colorId ? Number(colorId) : null,
          gender: gender || null,
          description,
          material: material || null,
          features: features || null,
          styleNotes: styleNotes || null,
          customFeatures: customFeatures.filter(f => f.label.trim() || f.value.trim()),
          sizeType, sizeGroups, premium,
          noBoxPrice: noBoxPrice ? Number(noBoxPrice) : null,
          modelKey: modelKey.trim() || null,
          widthCm: widthCm ? Number(widthCm) : null,
          heightCm: heightCm ? Number(heightCm) : null,
          depthCm: depthCm ? Number(depthCm) : null,
          article: article || null,
          collabBrandIds,
          fragranceNotes: (fragranceTop || fragranceMiddle || fragranceBase)
            ? { top: fragranceTop || null, middle: fragranceMiddle || null, base: fragranceBase || null }
            : null,
          sillageDescription: fragranceSillage || null,
          occasion: fragranceWearTime || null,
          season: fragranceSeason || null,
          perfumeVariants: serializeVariants(perfumeVariants),
        }),
      });
      const data = await authGuardOrData(res);
      if (!res.ok || !data?.success) { setMsg(data?.message || "Ошибка добавления"); return; }
      setMsg("Товар добавлен");
      setName(""); setPrice(""); setImageUrl(""); setBrandId(""); setColorId("");
    setGender(""); setDescription(""); setSubcategoryId(""); setSubcategorySlug(""); setSizeType("NONE");
      setBrandSizeAudience("all");
      setShoeGroups([newGroup()]); setClothGroups([newGroup()]);
      setCustomSizeInputs({});
      setPremium(false); setBadge(""); setGalleryText("");
      setMaterial(""); setFeatures(""); setStyleNotes("");
      setWidthCm(""); setHeightCm(""); setDepthCm(""); setArticle(""); setNoBoxPrice(""); setModelKey("");
      setFragranceTop(""); setFragranceMiddle(""); setFragranceBase(""); setFragranceSillage("");
      setFragranceWearTime(""); setFragranceSeason(""); setPerfumeVariants([newVariantRow()]);
      await loadCatalog();
    } catch (e: any) { setMsg(e?.message || "Ошибка добавления"); }
  };

  // --- Edit product ---
  const startEdit = (p: any) => {
    const hasOldPrice = p.oldPrice != null && p.oldPrice > 0;
    setEditingId(p.id);
    setEditForm({
      name: p.name || "",
      price: p.price != null ? String(p.price) : "",
      oldPrice: hasOldPrice ? String(p.oldPrice) : "",
      noBoxPrice: p.noBoxPrice != null && p.noBoxPrice > 0 ? String(p.noBoxPrice) : "",
      modelKey: p.modelKey || "",
      discountMode: hasOldPrice,
      imageUrl: p.imageUrl || "",
      galleryText: Array.isArray(p.images) ? p.images.join("\n") : "",
      description: p.description || "",
      categoryId: p.categoryId ? String(p.categoryId) : "",
      subcategory: p.subcategory || "",
      brandId: p.brandId ? String(p.brandId) : "",
      colorId: p.colorId ? String(p.colorId) : "",
      gender: p.gender || "",
      badge: p.badge || "",
      premium: Boolean(p.premium),
      material: p.material || "",
      features: p.features || "",
      styleNotes: p.styleNotes || "",
      widthCm: p.widthCm ? String(p.widthCm) : "",
      heightCm: p.heightCm ? String(p.heightCm) : "",
      depthCm: p.depthCm ? String(p.depthCm) : "",
      article: p.article || "",
      fragranceTop: (p.fragranceNotes as any)?.top || "",
      fragranceMiddle: (p.fragranceNotes as any)?.middle || "",
      fragranceBase: (p.fragranceNotes as any)?.base || "",
      fragranceSillage: p.sillageDescription || "",
      fragranceWearTime: p.occasion || "",
      fragranceSeason: p.season || "",
    });
    setEditCollabBrandIds(Array.isArray(p.collabBrandIds) ? p.collabBrandIds : []);
    setEditCollabSearch("");
    setEditCustomFeatures(Array.isArray(p.customFeatures) ? p.customFeatures : []);
    const variants = Array.isArray(p.PerfumeVariant) ? p.PerfumeVariant : [];
    setEditPerfumeVariants(
      variants.length
        ? variants
            .slice()
            .sort((a: any, b: any) => (a.volumeMl ?? 0) - (b.volumeMl ?? 0))
            .map((v: any) => ({
              id: Math.random().toString(36).slice(2),
              volumeMl: v.volumeMl != null ? String(v.volumeMl) : "",
              price: v.price != null ? String(v.price) : "",
              oldPrice: v.oldPrice != null ? String(v.oldPrice) : "",
            }))
        : [newVariantRow()]
    );
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditForm(emptyEditForm());
  };

  const setEditField = (field: keyof EditForm, value: any) => {
    setEditForm((prev) => ({ ...prev, [field]: value }));
  };

  const saveEdit = async () => {
    if (editingId === null) return;
    setMsg(null);
    setSavingEdit(true);
    try {
      const newPrice = editForm.price ? Number(editForm.price) : null;

      let oldPrice: number | null = null;
      if (editForm.discountMode && editForm.oldPrice) {
        oldPrice = Number(editForm.oldPrice);
      }

      const res = await fetch(`/api/admin/products/${editingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editForm.name,
          price: newPrice,
          oldPrice: editForm.discountMode ? oldPrice : null,
          description: editForm.description || null,
          imageUrl: editForm.imageUrl || null,
          images: editForm.galleryText.split("\n").map((l) => l.trim()).filter(Boolean),
          categoryId: editForm.categoryId ? Number(editForm.categoryId) : undefined,
          subcategory: editForm.subcategory || null,
          brandId: editForm.brandId ? Number(editForm.brandId) : null,
          colorId: editForm.colorId ? Number(editForm.colorId) : null,
          gender: editForm.gender || null,
          badge: editForm.badge || null,
          premium: editForm.premium,
          material: editForm.material || null,
          features: editForm.features || null,
          styleNotes: editForm.styleNotes || null,
          widthCm: editForm.widthCm ? Number(editForm.widthCm) : null,
          heightCm: editForm.heightCm ? Number(editForm.heightCm) : null,
          depthCm: editForm.depthCm ? Number(editForm.depthCm) : null,
          noBoxPrice: editForm.noBoxPrice ? Number(editForm.noBoxPrice) : null,
          modelKey: editForm.modelKey.trim() || null,
          article: editForm.article || null,
          collabBrandIds: editCollabBrandIds,
          customFeatures: editCustomFeatures.filter(f => f.label.trim() || f.value.trim()),
          fragranceNotes: (editForm.fragranceTop || editForm.fragranceMiddle || editForm.fragranceBase)
            ? { top: editForm.fragranceTop || null, middle: editForm.fragranceMiddle || null, base: editForm.fragranceBase || null }
            : null,
          sillageDescription: editForm.fragranceSillage || null,
          occasion: editForm.fragranceWearTime || null,
          season: editForm.fragranceSeason || null,
          perfumeVariants: serializeVariants(editPerfumeVariants),
        }),
      });
      const data = await authGuardOrData(res);
      if (!res.ok || !data?.success) {
        setMsg(data?.message || "Ошибка сохранения");
        return;
      }
      setMsg("Товар обновлён");
      // Update product in list
      setProducts((prev) => prev.map((p) => (p.id === editingId ? { ...p, ...data.product } : p)));
      setEditingId(null);
      setEditForm(emptyEditForm());
    } catch (e: any) {
      setMsg(e?.message || "Ошибка сохранения");
    } finally {
      setSavingEdit(false);
    }
  };

  const removeProduct = async (id: number) => {
    setMsg(null);
    if (!window.confirm("Удалить этот товар?")) return;
    try {
      const res = await fetch(`/api/admin/products/${id}`, { method: "DELETE" });
      const data = await authGuardOrData(res);
      if (!res.ok || !data?.success) { setMsg(data?.message || "Ошибка удаления"); return; }
      setProducts((prev) => prev.filter((p) => p.id !== id));
      if (editingId === id) cancelEdit();
    } catch (e: any) { setMsg(e?.message || "Ошибка удаления"); }
  };

  // Дублировать товар — заполнить форму создания данными существующего товара
  const duplicateProduct = (p: any) => {
    setMsg(null);
    setName(p.name ? `${p.name} (копия)` : "");
    setPrice(p.price != null ? String(p.price) : "");
    setImageUrl(p.imageUrl || "");
    setGalleryText(Array.isArray(p.images) ? p.images.join("\n") : "");
    setCategoryId(p.categoryId ? String(p.categoryId) : "");
    setSubcategoryId("");
    setSubcategorySlug(p.subcategory || "");
    setBrandId(p.brandId ? String(p.brandId) : "");
    setColorId(p.colorId ? String(p.colorId) : "");
    setGender(p.gender || "");
    setDescription(p.description || "");
    setPremium(Boolean(p.premium));
    setBadge(p.badge || "");
    setMaterial(p.material || "");
    setFeatures(p.features || "");
    setStyleNotes(p.styleNotes || "");
    setWidthCm(p.widthCm != null ? String(p.widthCm) : "");
    setHeightCm(p.heightCm != null ? String(p.heightCm) : "");
    setDepthCm(p.depthCm != null ? String(p.depthCm) : "");
    setArticle(p.article || "");
    setModelKey("");
    setNoBoxPrice("");
    setCollabBrandIds(Array.isArray(p.collabBrandIds) ? p.collabBrandIds : []);
    setCustomFeatures(Array.isArray(p.customFeatures) ? p.customFeatures.map((f: any) => ({ label: f?.label || "", value: f?.value || "" })) : []);
    setSizeType("NONE");
    setShoeGroups([newGroup()]);
    setClothGroups([newGroup()]);
    // Парфюм: переносим ноты/описание и цены по объёму
    setFragranceTop((p.fragranceNotes as any)?.top || "");
    setFragranceMiddle((p.fragranceNotes as any)?.middle || "");
    setFragranceBase((p.fragranceNotes as any)?.base || "");
    setFragranceSillage(p.sillageDescription || "");
    setFragranceWearTime(p.occasion || "");
    setFragranceSeason(p.season || "");
    setPerfumeVariants(
      Array.isArray(p.PerfumeVariant) && p.PerfumeVariant.length
        ? p.PerfumeVariant.slice()
            .sort((a: any, b: any) => (a.volumeMl ?? 0) - (b.volumeMl ?? 0))
            .map((v: any) => ({
              id: Math.random().toString(36).slice(2),
              volumeMl: v.volumeMl != null ? String(v.volumeMl) : "",
              price: v.price != null ? String(v.price) : "",
              oldPrice: v.oldPrice != null ? String(v.oldPrice) : "",
            }))
        : [newVariantRow()]
    );
    setMsg("Данные товара скопированы в форму добавления выше — поменяйте название, цену, фото и размеры");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Поиск товаров по названию, бренду, артикулу, категории/подкатегории
  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p: any) => {
      const haystack = [
        p.name,
        p.Brand?.name,
        p.Category?.name,
        p.subcategory,
        p.article,
        p.modelKey,
        p.id != null ? String(p.id) : "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [products, productSearch]);

  // Уникальные modelKey из всех товаров — для автокомплита
  const modelKeySuggestions = Array.from(
    new Set(products.map((p: any) => p.modelKey).filter(Boolean))
  ) as string[];

  return (
    <div className="grid gap-10">
      {/* datalist для автокомплита modelKey */}
      <datalist id="modelkey-suggestions">
        {modelKeySuggestions.map((k) => (
          <option key={k} value={k} />
        ))}
      </datalist>
      {/* Catalog helpers */}
      <section>
        <h2 className="text-lg font-semibold">Каталог: бренды и категории</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-black/10 p-4">
            <div className="text-sm font-semibold">Добавить бренд</div>
            <input className={"mt-3 " + inputCls} placeholder="Название бренда" value={newBrand} onChange={(e) => setNewBrand(e.target.value)} />
            <input className={"mt-3 " + inputCls} placeholder="Ссылка на логотип (URL)" value={newBrandLogo} onChange={(e) => setNewBrandLogo(e.target.value)} />
            <div className="mt-3">
              <ImageKitUploadField
                folder="/stage/brands"
                label="Загрузить логотип"
                onUploaded={setNewBrandLogo}
              />
            </div>
            <button onClick={addBrand} className={"mt-3 " + btnPrimary}>Добавить</button>
          </div>
          <div className="rounded-2xl border border-black/10 p-4">
            <div className="text-sm font-semibold">Добавить категорию</div>
            <input className={"mt-3 " + inputCls} placeholder="Название категории" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
            <button onClick={addCategory} className={"mt-3 " + btnPrimary}>Добавить</button>
          </div>
          <div className="rounded-2xl border border-black/10 p-4">
            <div className="text-sm font-semibold">Добавить подкатегорию</div>
            <input className={"mt-3 " + inputCls} placeholder="Название подкатегории" value={newSubcategory} onChange={(e) => setNewSubcategory(e.target.value)} />
            <select className={"mt-3 " + inputCls} value={newSubcategoryCategoryId} onChange={(e) => setNewSubcategoryCategoryId(e.target.value)}>
              <option value="">Категория</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button onClick={addSubcategory} className={"mt-3 " + btnPrimary}>Добавить</button>
          </div>
          <div className="rounded-2xl border border-black/10 p-4">
            <div className="text-sm font-semibold">Добавить цвет</div>
            <input className={"mt-3 " + inputCls} placeholder="Название цвета" value={newColor} onChange={(e) => setNewColor(e.target.value)} />
            <button onClick={addColor} className={"mt-3 " + btnPrimary}>Добавить</button>
          </div>
        </div>
        {catalogMsg && <div className="mt-3 text-sm">{catalogMsg}</div>}
      </section>

      {/* Create product */}
      <section>
        <h2 className="text-lg font-semibold">Добавить товар</h2>
        {loading ? (
          <div className="mt-4 text-sm text-black/60">Загрузка справочников...</div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <input className={inputCls} placeholder="Название" value={name} onChange={(e) => setName(e.target.value)} />
            <input className={inputCls + " disabled:bg-black/5"} placeholder="Цена (если без размеров)" value={price} onChange={(e) => setPrice(e.target.value)} disabled={sizeType !== "NONE"} />
            <input className={inputCls} placeholder="Цена без коробки (опционально)" value={noBoxPrice} onChange={(e) => setNoBoxPrice(e.target.value)} />
            {noBoxPrice && price && Number(noBoxPrice) > 0 && (
              <div className="sm:col-span-2 text-xs text-black/60">
                Скидка без коробки: <span className="text-green-600 font-semibold">{Math.round(100 - (Number(noBoxPrice) / Number(price)) * 100)}%</span>
                {" · "}{Number(price).toLocaleString("ru-RU")} → {Number(noBoxPrice).toLocaleString("ru-RU")} ₽
              </div>
            )}
            <div className="sm:col-span-2 grid gap-3 md:grid-cols-[minmax(0,1fr)_320px]">
              <input className={inputCls} placeholder="Ссылка на фото" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
              <ImageKitUploadField
                folder="/stage/products"
                label="Загрузить главное фото"
                onUploaded={setImageUrl}
              />
            </div>
            <div className="sm:col-span-2 grid gap-3 md:grid-cols-[minmax(0,1fr)_320px]">
              <textarea className={inputCls} placeholder="Галерея фото (по одному URL на строку)" rows={4} value={galleryText} onChange={(e) => setGalleryText(e.target.value)} />
              <ImageKitUploadField
                folder="/stage/products/gallery"
                label="Добавить в галерею"
                onUploaded={(url) => setGalleryText((prev) => (prev.trim() ? `${prev.trim()}\n${url}` : url))}
              />
            </div>
            <select className={inputCls} value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setSubcategoryId(""); setSubcategorySlug(""); }}>
              <option value="">Категория</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className={inputCls} value={subcategorySlug} onChange={(e) => setSubcategorySlug(e.target.value)}>
              <SubcategoryOptions categoryId={categoryId} subcategories={subcategories} current={subcategorySlug} />
            </select>
            {!subcategoriesEnabled && <div className="sm:col-span-2 text-xs text-red-600">Подкатегории недоступны. Выполни `npx prisma db push` и `npx prisma generate`, затем перезапусти сервер.</div>}
            <select className={inputCls} value={brandId} onChange={(e) => setBrandId(e.target.value)}>
              <option value="">Бренд (необязательно)</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            {/* Collab brand picker (add form) */}
            <div className="sm:col-span-2">
              <p className="text-xs font-semibold text-black/50 mb-1">Коллаборация брендов (необязательно)</p>
              <input
                className={inputCls}
                placeholder="Поиск бренда для коллаборации..."
                value={collabSearch}
                onChange={(e) => setCollabSearch(e.target.value)}
              />
              {collabSearch.trim() && (
                <div className="mt-1 rounded-xl border border-black/10 bg-white shadow-lg max-h-48 overflow-y-auto">
                  {brands.filter((b) => b.name.toLowerCase().includes(collabSearch.toLowerCase()) && !collabBrandIds.includes(b.id)).map((b) => (
                    <button key={b.id} type="button"
                      className="w-full text-left px-3 py-2 text-sm hover:bg-black/[0.04] transition-colors"
                      onClick={() => { setCollabBrandIds((p) => [...p, b.id]); setCollabSearch(""); }}
                    >{b.name}</button>
                  ))}
                  {brands.filter((b) => b.name.toLowerCase().includes(collabSearch.toLowerCase()) && !collabBrandIds.includes(b.id)).length === 0 && (
                    <div className="px-3 py-2 text-sm text-black/40">Не найдено</div>
                  )}
                </div>
              )}
              {collabBrandIds.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {collabBrandIds.map((id) => {
                    const b = brands.find((x) => x.id === id);
                    return b ? (
                      <span key={id} className="flex items-center gap-1 rounded-full bg-black text-white text-xs px-3 py-1 font-semibold">
                        {b.name}
                        <button type="button" className="ml-1 opacity-70 hover:opacity-100" onClick={() => setCollabBrandIds((p) => p.filter((x) => x !== id))}>✕</button>
                      </span>
                    ) : null;
                  })}
                </div>
              )}
            </div>
            <select
              className={inputCls}
              value={brandSizeAudience}
              onChange={(e) => setBrandSizeAudience(e.target.value as BrandSizeAudienceKey)}
            >
              {BRAND_SIZE_AUDIENCES.map((audience) => (
                <option key={audience.key} value={audience.key}>
                  Линейка бренда: {audience.shortLabel.toLowerCase()}
                </option>
              ))}
            </select>
            {selectedBrand && activeBrandChartCategory && activeBrandSizeLabels.length > 0 && (
              <div className="sm:col-span-2 rounded-2xl border border-black/10 bg-black/[0.02] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">
                      Сетка {selectedBrand.name}: {activeBrandChartCategory.label} · {activeBrandChartAudience?.label ?? "Общая линейка"}
                    </div>
                    <p className="mt-1 text-xs leading-5 text-black/55">
                      Это только линейка размеров бренда для подстановки. Мужская/женская коллекция задается отдельным полем “Пол” ниже.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={applyBrandSizeLabels}
                    className="rounded-full bg-black px-4 py-2 text-xs font-semibold text-white"
                  >
                    Подставить размеры
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {activeBrandSizeLabels.map((label) => (
                    <span key={label} className="rounded-full border border-black/10 bg-white px-3 py-1 text-xs font-semibold">
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <select className={inputCls} value={colorId} onChange={(e) => setColorId(e.target.value)}>
              <option value="">Цвет (необязательно)</option>
              {colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className={inputCls} value={gender} onChange={(e) => setGender(e.target.value)}>
              <option value="">Пол (необязательно)</option>
              <option value="men">Мужское</option>
              <option value="women">Женское</option>
              <option value="unisex">Унисекс</option>
            </select>
            <select className={inputCls} value={sizeType} onChange={(e) => setSizeType(e.target.value as "NONE" | "SHOE" | "CLOTH")}>
              <option value="NONE">Без размеров</option>
              <option value="SHOE">Обувь</option>
              <option value="CLOTH">Одежда</option>
            </select>
            <textarea className={inputCls + " sm:col-span-2"} placeholder="Описание" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />

            {isFragrance && (
              <div className="sm:col-span-2 rounded-2xl border border-[#c084fc]/40 bg-[#faf5ff] p-4">
                <div className="text-sm font-semibold text-purple-800">Парфюмерия</div>

                {/* Цены по объёму */}
                <div className="mt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-purple-700">Цены по объёму (мл)</span>
                    <button
                      type="button"
                      onClick={() => setPerfumeVariants((p) => [...p, newVariantRow()])}
                      className="rounded-full bg-purple-700 text-white text-xs px-3 py-1 font-semibold hover:bg-purple-800 transition"
                    >
                      + Добавить объём
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-[88px_1fr_1fr_28px] gap-2 text-[10px] font-semibold uppercase tracking-wide text-purple-500">
                    <span>Объём, мл</span><span>Цена ₽</span><span>Старая ₽ (опц.)</span><span />
                  </div>
                  <div className="mt-1 space-y-2">
                    {perfumeVariants.map((v) => (
                      <div key={v.id} className="grid grid-cols-[88px_1fr_1fr_28px] gap-2 items-center">
                        <input className={inputCls} placeholder="50" value={v.volumeMl}
                          onChange={(e) => setPerfumeVariants((p) => p.map((x) => x.id === v.id ? { ...x, volumeMl: e.target.value } : x))} />
                        <input className={inputCls} placeholder="25000" value={v.price}
                          onChange={(e) => setPerfumeVariants((p) => p.map((x) => x.id === v.id ? { ...x, price: e.target.value } : x))} />
                        <input className={inputCls} placeholder="—" value={v.oldPrice}
                          onChange={(e) => setPerfumeVariants((p) => p.map((x) => x.id === v.id ? { ...x, oldPrice: e.target.value } : x))} />
                        <button type="button" onClick={() => setPerfumeVariants((p) => p.length > 1 ? p.filter((x) => x.id !== v.id) : p)}
                          className="shrink-0 w-7 h-7 rounded-full bg-red-50 text-red-500 hover:bg-red-100 flex items-center justify-center font-bold text-sm transition">✕</button>
                      </div>
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-purple-500">Напр. 50 мл — 25000 ₽, 100 мл — 38000 ₽. Цена товара в каталоге = минимальный объём.</p>
                </div>

                <div className="mt-4 text-xs font-semibold text-purple-700">Ноты и описание</div>
                <div className="mt-2 grid gap-3">
                  <input className={inputCls} placeholder="Верхние ноты (напр. Бергамот, Лимон, Грейпфрут)" value={fragranceTop} onChange={(e) => setFragranceTop(e.target.value)} />
                  <input className={inputCls} placeholder="Средние ноты (напр. Роза, Жасмин, Пачули)" value={fragranceMiddle} onChange={(e) => setFragranceMiddle(e.target.value)} />
                  <input className={inputCls} placeholder="Базовые ноты (напр. Сандал, Мускус, Амбра)" value={fragranceBase} onChange={(e) => setFragranceBase(e.target.value)} />
                  <input className={inputCls} placeholder="Шлейф / стойкость (напр. 6–8 часов, умеренный шлейф)" value={fragranceSillage} onChange={(e) => setFragranceSillage(e.target.value)} />
                  <input className={inputCls} placeholder="Когда носить (напр. для офиса и дневных выходов)" value={fragranceWearTime} onChange={(e) => setFragranceWearTime(e.target.value)} />
                  <input className={inputCls} placeholder="Сезон (напр. весна-лето)" value={fragranceSeason} onChange={(e) => setFragranceSeason(e.target.value)} />
                </div>
                <p className="mt-1 text-xs text-purple-500">«Когда носить» и «Сезон» если не заполнить — подставятся автоматически по нотам.</p>
              </div>
            )}

            <div className="sm:col-span-2 rounded-2xl border border-black/10 p-4">
              <div className="text-sm font-semibold">Характеристики товара</div>
              <div className="mt-2 text-xs text-black/60">Если оставить пустым — будут значения по умолчанию.</div>
              <div className="mt-3 grid gap-3">
                <input className={inputCls} placeholder="Артикул производителя" value={article} onChange={(e) => setArticle(e.target.value)} />
                <div>
                  <input list="modelkey-suggestions" className={inputCls + " w-full"} placeholder="Ключ модели — напр. «nike-dunk-low-2024»" value={modelKey} onChange={(e) => setModelKey(e.target.value)} />
                  <p className="mt-1 text-xs text-black/40">Одинаковый у всех цветов одной модели → появятся как «Другие цвета» на странице товара</p>
                </div>
                <input className={inputCls} placeholder="Материалы" value={material} onChange={(e) => setMaterial(e.target.value)} />
                <input className={inputCls} placeholder="Комфорт / Габариты (для аксессуаров: длина цепи, размер и т.д.)" value={features} onChange={(e) => setFeatures(e.target.value)} />
                <input className={inputCls} placeholder="Дизайн" value={styleNotes} onChange={(e) => setStyleNotes(e.target.value)} />

                {/* Кастомные характеристики */}
                <div className="sm:col-span-2 mt-1">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-black/60">Дополнительные характеристики</span>
                    <button type="button" onClick={() => setCustomFeatures(p => [...p, { label: "", value: "" }])}
                      className="flex items-center gap-1 rounded-full bg-black text-white text-xs px-3 py-1 font-semibold hover:bg-black/80 transition">
                      + Добавить строку
                    </button>
                  </div>
                  <div className="space-y-2">
                    {customFeatures.map((f, i) => (
                      <div key={i} className="flex gap-2 items-center">
                        <input className={inputCls + " flex-1"} placeholder="Название (напр. Внутренняя отделка)" value={f.label}
                          onChange={(e) => setCustomFeatures(p => p.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
                        <input className={inputCls + " flex-[2]"} placeholder="Значение (напр. плотная подкладка из текстиля)" value={f.value}
                          onChange={(e) => setCustomFeatures(p => p.map((x, j) => j === i ? { ...x, value: e.target.value } : x))} />
                        <button type="button" onClick={() => setCustomFeatures(p => p.filter((_, j) => j !== i))}
                          className="shrink-0 w-7 h-7 rounded-full bg-red-50 text-red-500 hover:bg-red-100 flex items-center justify-center font-bold text-sm transition">
                          ✕
                        </button>
                      </div>
                    ))}
                    {customFeatures.length === 0 && (
                      <p className="text-xs text-black/30 italic">Нажмите «+ Добавить строку» чтобы добавить свои характеристики</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="sm:col-span-2 rounded-2xl border border-black/10 p-4">
              <div className="text-sm font-semibold">Габариты товара — сумки / аксессуары (см)</div>
              <div className="mt-1 text-xs text-black/50">Для сумок и аксессуаров. Заполни хотя бы одно поле — остальные оставь пустыми если не нужны.</div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <input className={inputCls} placeholder="Высота" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} />
                <input className={inputCls} placeholder="Ширина" value={widthCm} onChange={(e) => setWidthCm(e.target.value)} />
                <input className={inputCls} placeholder="Глубина / Толщина" value={depthCm} onChange={(e) => setDepthCm(e.target.value)} />
              </div>
            </div>

            <label className="sm:col-span-2 flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4" checked={premium} onChange={(e) => setPremium(e.target.checked)} />
              Премиум товар (показывать на premium странице)
            </label>
            <input className={inputCls + " sm:col-span-2"} placeholder="Тематика/подборка (badge), например: urban capsule" value={badge} onChange={(e) => setBadge(e.target.value)} />

            {sizeType !== "NONE" && (
              <div className="sm:col-span-2 rounded-2xl border border-black/10 p-4">
                <div className="text-sm font-semibold">Цены по размерам</div>
                <div className="mt-2 text-xs text-black/60">Создай группу: укажи цену и выбери размеры.</div>
                {(sizeType === "SHOE" ? shoeGroups : clothGroups).map((group) => (
                  <div key={group.id} className="mt-4 rounded-2xl border border-black/10 p-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        className="w-40 rounded-xl border border-black/10 px-3 py-2 text-sm"
                        placeholder="Цена"
                        value={group.price}
                        onChange={(e) =>
                          sizeType === "SHOE"
                            ? setShoeGroups((prev) => prev.map((g) => (g.id === group.id ? { ...g, price: e.target.value } : g)))
                            : setClothGroups((prev) => prev.map((g) => (g.id === group.id ? { ...g, price: e.target.value } : g)))
                        }
                      />
                      <button
                        onClick={() =>
                          sizeType === "SHOE"
                            ? setShoeGroups((prev) => prev.filter((g) => g.id !== group.id))
                            : setClothGroups((prev) => prev.filter((g) => g.id !== group.id))
                        }
                        className="text-xs text-red-600"
                      >
                        Удалить группу
                      </button>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(sizeType === "SHOE" ? sizes : sizeCls).map((size) => {
                        const checked = sizeType === "SHOE" ? group.sizeIds.includes(size.id) : group.sizeClIds.includes(size.id);
                        return (
                          <label key={`${group.id}-${size.id}`} className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${checked ? "border-black bg-black text-white" : "border-black/10"}`}>
                            <input type="checkbox" className="hidden" checked={checked} onChange={() => toggleSize(group.id, size.id, sizeType === "SHOE" ? "shoe" : "cloth")} />
                            {size.name}
                          </label>
                        );
                      })}
                    </div>
                    <div className="mt-4 rounded-2xl bg-black/[0.03] p-3">
                      <div className="text-xs font-semibold uppercase tracking-[0.16em] text-black/45">
                        Свои размеры
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {group.sizeLabels.map((label) => (
                          <button
                            key={`${group.id}-${label}`}
                            type="button"
                            onClick={() => removeCustomSizeLabel(group.id, label, sizeType === "SHOE" ? "shoe" : "cloth")}
                            className="rounded-full bg-black px-3 py-1 text-xs font-semibold text-white"
                            title="Нажмите, чтобы убрать"
                          >
                            {label} ×
                          </button>
                        ))}
                        {group.sizeLabels.length === 0 && (
                          <span className="text-xs text-black/45">
                            Можно добавить любые значения: XS/S/M, 46, 39 EUR, M/L, 17.
                          </span>
                        )}
                      </div>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <input
                          className="min-w-0 flex-1 rounded-xl border border-black/10 bg-white px-3 py-2 text-sm"
                          placeholder="Например: XS или 46 или 39 EUR"
                          value={customSizeInputs[group.id] ?? ""}
                          onChange={(event) =>
                            setCustomSizeInputs((prev) => ({
                              ...prev,
                              [group.id]: event.target.value,
                            }))
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              addCustomSizeLabel(group.id, sizeType === "SHOE" ? "shoe" : "cloth");
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => addCustomSizeLabel(group.id, sizeType === "SHOE" ? "shoe" : "cloth")}
                          className="rounded-full border border-black/10 px-4 py-2 text-xs font-semibold transition hover:bg-black hover:text-white"
                        >
                          Добавить свой размер
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
                <button
                  onClick={() => sizeType === "SHOE" ? setShoeGroups((prev) => [...prev, newGroup()]) : setClothGroups((prev) => [...prev, newGroup()])}
                  className="mt-4 rounded-full border border-black/10 px-4 py-2 text-xs font-semibold"
                >
                  Добавить группу размеров
                </button>
              </div>
            )}

            <div className="sm:col-span-2">
              <button onClick={submit} className={btnPrimary}>Добавить</button>
              {msg && <span className="ml-3 text-sm">{msg}</span>}
            </div>
          </div>
        )}
      </section>

      {/* Product list */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Товары</h2>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Поиск по названию, бренду, артикулу, категории..."
              className={`${inputCls} sm:w-80`}
            />
            {productSearch && (
              <button onClick={() => setProductSearch("")} className={btnSecondary}>
                Сбросить
              </button>
            )}
          </div>
        </div>
        {productSearch && (
          <div className="mt-2 text-xs text-black/50">
            Найдено: {filteredProducts.length} из {products.length}
          </div>
        )}
        {msg && editingId !== null && <div className="mt-2 text-sm">{msg}</div>}
        <div className="mt-4 grid gap-3">
          {filteredProducts.length === 0 ? (
            <div className="text-sm text-black/60">
              {productSearch ? "Ничего не найдено по вашему запросу." : "Нет товаров для отображения."}
            </div>
          ) : (
            filteredProducts.map((p) => (
              <div key={p.id}>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/10 p-4">
                  <div className="flex items-center gap-3">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl} alt={p.name} className="h-12 w-12 rounded-xl object-cover" />
                    ) : (
                      <div className="h-12 w-12 rounded-xl bg-black/5" />
                    )}
                    <div>
                      <div className="text-sm font-semibold">{p.name}</div>
                      <div className="text-xs text-black/60">
                        {p.Category?.name || "Без категории"} • {p.Brand?.name || "Без бренда"}
                        {p.Color?.name ? ` • ${p.Color.name}` : ""}
                        {p.gender ? ` • ${p.gender === "men" ? "Мужское" : p.gender === "women" ? "Женское" : "Унисекс"}` : ""}
                        {p.premium ? " • Премиум" : ""}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-sm font-semibold">
                      {p.oldPrice ? (
                        <>
                          <span className="line-through text-black/40 mr-1">{Number(p.oldPrice).toLocaleString("ru-RU")} ₽</span>
                          <span className="text-red-600">{p.price ? `${Number(p.price).toLocaleString("ru-RU")} ₽` : "—"}</span>
                        </>
                      ) : (
                        p.price ? `${Number(p.price).toLocaleString("ru-RU")} ₽` : "—"
                      )}
                    </div>
                    <button
                      onClick={() => editingId === p.id ? cancelEdit() : startEdit(p)}
                      className="text-xs text-black/70 hover:text-black transition"
                    >
                      {editingId === p.id ? "Отмена" : "Редактировать"}
                    </button>
                    <button onClick={() => duplicateProduct(p)} className="text-xs text-black/70 hover:text-black transition">
                      Дублировать
                    </button>
                    <button onClick={() => removeProduct(p.id)} className="text-xs text-red-600 hover:text-red-800 transition">
                      Удалить
                    </button>
                  </div>
                </div>

                {/* Full edit form */}
                {editingId === p.id && (
                  <div className="mt-2 rounded-2xl border border-black/5 bg-black/[0.02] p-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <div className="text-xs font-semibold text-black/70 mb-2">Основное</div>
                      </div>
                      <input className={inputCls} placeholder="Название" value={editForm.name} onChange={(e) => setEditField("name", e.target.value)} />
                      <input className={inputCls} placeholder="Новая цена" value={editForm.price} onChange={(e) => setEditField("price", e.target.value)} />

                      {/* Discount toggle */}
                      <div className="sm:col-span-2">
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" className="h-4 w-4" checked={editForm.discountMode} onChange={(e) => setEditField("discountMode", e.target.checked)} />
                          Скидка (показать старую цену зачёркнутой)
                        </label>
                        {editForm.discountMode && (
                          <div className="mt-2 flex items-center gap-3">
                            <input
                              className={inputCls + " max-w-xs"}
                              placeholder="Старая цена (до скидки)"
                              value={editForm.oldPrice}
                              onChange={(e) => setEditField("oldPrice", e.target.value)}
                            />
                            {editForm.oldPrice && editForm.price && (
                              <span className="text-xs text-black/60">
                                <span className="line-through">{Number(editForm.oldPrice).toLocaleString("ru-RU")} ₽</span>
                                {" → "}
                                <span className="text-red-600 font-semibold">{Number(editForm.price).toLocaleString("ru-RU")} ₽</span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-sm font-medium mb-1">Цена без коробки / комплекта (опционально)</label>
                        <div className="flex items-center gap-3">
                          <input
                            className={inputCls + " max-w-xs"}
                            placeholder="Например: 38000"
                            value={editForm.noBoxPrice}
                            onChange={(e) => setEditField("noBoxPrice", e.target.value)}
                          />
                          {editForm.noBoxPrice && editForm.price && Number(editForm.noBoxPrice) > 0 && (
                            <span className="text-xs text-black/60">
                              Скидка: <span className="text-green-600 font-semibold">
                                {Math.round(100 - (Number(editForm.noBoxPrice) / Number(editForm.price)) * 100)}%
                              </span> · {Number(editForm.price).toLocaleString("ru-RU")} → {Number(editForm.noBoxPrice).toLocaleString("ru-RU")} ₽
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="sm:col-span-2 grid gap-3 md:grid-cols-[minmax(0,1fr)_320px]">
                        <input className={inputCls} placeholder="Ссылка на главное фото" value={editForm.imageUrl} onChange={(e) => setEditField("imageUrl", e.target.value)} />
                        <ImageKitUploadField
                          folder="/stage/products"
                          label="Заменить фото"
                          onUploaded={(url) => setEditField("imageUrl", url)}
                        />
                      </div>
                      <div className="sm:col-span-2 grid gap-3 md:grid-cols-[minmax(0,1fr)_320px]">
                        <textarea className={inputCls} placeholder="Галерея фото (по одному URL на строку)" rows={3} value={editForm.galleryText} onChange={(e) => setEditField("galleryText", e.target.value)} />
                        <ImageKitUploadField
                          folder="/stage/products/gallery"
                          label="Добавить в галерею"
                          onUploaded={(url) => setEditField("galleryText", editForm.galleryText.trim() ? `${editForm.galleryText.trim()}\n${url}` : url)}
                        />
                      </div>
                      <textarea className={inputCls + " sm:col-span-2"} placeholder="Описание" rows={3} value={editForm.description} onChange={(e) => setEditField("description", e.target.value)} />

                      <select className={inputCls} value={editForm.categoryId} onChange={(e) => setEditField("categoryId", e.target.value)}>
                        <option value="">Категория</option>
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      <select className={inputCls} value={editForm.subcategory} onChange={(e) => setEditField("subcategory", e.target.value)}>
                        <SubcategoryOptions categoryId={editForm.categoryId} subcategories={subcategories} current={editForm.subcategory} />
                      </select>
                      <select className={inputCls} value={editForm.brandId} onChange={(e) => setEditField("brandId", e.target.value)}>
                        <option value="">Бренд</option>
                        {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                      {/* Collab brand picker (edit form) */}
                      <div className="sm:col-span-2">
                        <p className="text-xs font-semibold text-black/50 mb-1">Коллаборация брендов</p>
                        <input
                          className={inputCls}
                          placeholder="Поиск бренда для коллаборации..."
                          value={editCollabSearch}
                          onChange={(e) => setEditCollabSearch(e.target.value)}
                        />
                        {editCollabSearch.trim() && (
                          <div className="mt-1 rounded-xl border border-black/10 bg-white shadow-lg max-h-48 overflow-y-auto">
                            {brands.filter((b) => b.name.toLowerCase().includes(editCollabSearch.toLowerCase()) && !editCollabBrandIds.includes(b.id)).map((b) => (
                              <button key={b.id} type="button"
                                className="w-full text-left px-3 py-2 text-sm hover:bg-black/[0.04] transition-colors"
                                onClick={() => { setEditCollabBrandIds((p) => [...p, b.id]); setEditCollabSearch(""); }}
                              >{b.name}</button>
                            ))}
                            {brands.filter((b) => b.name.toLowerCase().includes(editCollabSearch.toLowerCase()) && !editCollabBrandIds.includes(b.id)).length === 0 && (
                              <div className="px-3 py-2 text-sm text-black/40">Не найдено</div>
                            )}
                          </div>
                        )}
                        {editCollabBrandIds.length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-2">
                            {editCollabBrandIds.map((id) => {
                              const b = brands.find((x) => x.id === id);
                              return b ? (
                                <span key={id} className="flex items-center gap-1 rounded-full bg-black text-white text-xs px-3 py-1 font-semibold">
                                  {b.name}
                                  <button type="button" className="ml-1 opacity-70 hover:opacity-100" onClick={() => setEditCollabBrandIds((p) => p.filter((x) => x !== id))}>✕</button>
                                </span>
                              ) : null;
                            })}
                          </div>
                        )}
                      </div>
                      <select className={inputCls} value={editForm.colorId} onChange={(e) => setEditField("colorId", e.target.value)}>
                        <option value="">Цвет</option>
                        {colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      <select className={inputCls} value={editForm.gender} onChange={(e) => setEditField("gender", e.target.value)}>
                        <option value="">Пол</option>
                        <option value="men">Мужское</option>
                        <option value="women">Женское</option>
                        <option value="unisex">Унисекс</option>
                      </select>
                      <input className={inputCls} placeholder="Тематика (badge)" value={editForm.badge} onChange={(e) => setEditField("badge", e.target.value)} />
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" className="h-4 w-4" checked={editForm.premium} onChange={(e) => setEditField("premium", e.target.checked)} />
                        Премиум
                      </label>

                      <div className="sm:col-span-2 mt-2">
                        <div className="text-xs font-semibold text-black/70 mb-2">Характеристики</div>
                      </div>
                      <input className={inputCls + " sm:col-span-2"} placeholder="Артикул производителя" value={editForm.article} onChange={(e) => setEditField("article", e.target.value)} />
                      <div className="sm:col-span-2">
                        <input
                          list="modelkey-suggestions"
                          className={inputCls + " w-full"}
                          placeholder="Ключ модели — напр. «nike-dunk-low-2024»"
                          value={editForm.modelKey}
                          onChange={(e) => setEditField("modelKey", e.target.value)}
                        />
                        <p className="mt-1 text-xs text-black/40">Одинаковый у всех цветов одной модели → появятся как «Другие цвета»</p>
                      </div>
                      <input className={inputCls} placeholder="Материалы" value={editForm.material} onChange={(e) => setEditField("material", e.target.value)} />
                      <input className={inputCls} placeholder="Комфорт / Габариты (для аксессуаров: длина цепи, размер и т.д.)" value={editForm.features} onChange={(e) => setEditField("features", e.target.value)} />
                      <input className={inputCls + " sm:col-span-2"} placeholder="Дизайн" value={editForm.styleNotes} onChange={(e) => setEditField("styleNotes", e.target.value)} />

                      {isEditFragrance && (
                        <div className="sm:col-span-2 rounded-2xl border border-[#c084fc]/40 bg-[#faf5ff] p-4">
                          <div className="text-sm font-semibold text-purple-800">Парфюмерия</div>

                          {/* Цены по объёму */}
                          <div className="mt-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-purple-700">Цены по объёму (мл)</span>
                              <button type="button" onClick={() => setEditPerfumeVariants((p) => [...p, newVariantRow()])}
                                className="rounded-full bg-purple-700 text-white text-xs px-3 py-1 font-semibold hover:bg-purple-800 transition">
                                + Добавить объём
                              </button>
                            </div>
                            {editPerfumeVariants.length > 0 && (
                              <div className="mt-2 grid grid-cols-[88px_1fr_1fr_28px] gap-2 text-[10px] font-semibold uppercase tracking-wide text-purple-500">
                                <span>Объём, мл</span><span>Цена ₽</span><span>Старая ₽ (опц.)</span><span />
                              </div>
                            )}
                            <div className="mt-1 space-y-2">
                              {editPerfumeVariants.map((v) => (
                                <div key={v.id} className="grid grid-cols-[88px_1fr_1fr_28px] gap-2 items-center">
                                  <input className={inputCls} placeholder="50" value={v.volumeMl}
                                    onChange={(e) => setEditPerfumeVariants((p) => p.map((x) => x.id === v.id ? { ...x, volumeMl: e.target.value } : x))} />
                                  <input className={inputCls} placeholder="25000" value={v.price}
                                    onChange={(e) => setEditPerfumeVariants((p) => p.map((x) => x.id === v.id ? { ...x, price: e.target.value } : x))} />
                                  <input className={inputCls} placeholder="—" value={v.oldPrice}
                                    onChange={(e) => setEditPerfumeVariants((p) => p.map((x) => x.id === v.id ? { ...x, oldPrice: e.target.value } : x))} />
                                  <button type="button" onClick={() => setEditPerfumeVariants((p) => p.length > 1 ? p.filter((x) => x.id !== v.id) : p)}
                                    className="shrink-0 w-7 h-7 rounded-full bg-red-50 text-red-500 hover:bg-red-100 flex items-center justify-center font-bold text-sm transition">✕</button>
                                </div>
                              ))}
                              {editPerfumeVariants.length === 0 && (
                                <button type="button" onClick={() => setEditPerfumeVariants([newVariantRow()])}
                                  className="text-xs text-purple-600 underline">Добавить объём</button>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-purple-500">Цена товара = минимальный объём.</p>
                          </div>

                          <div className="mt-4 text-xs font-semibold text-purple-700">Ноты и описание</div>
                          <div className="mt-2 grid gap-3">
                            <input className={inputCls} placeholder="Верхние ноты" value={editForm.fragranceTop} onChange={(e) => setEditField("fragranceTop", e.target.value)} />
                            <input className={inputCls} placeholder="Средние ноты" value={editForm.fragranceMiddle} onChange={(e) => setEditField("fragranceMiddle", e.target.value)} />
                            <input className={inputCls} placeholder="Базовые ноты" value={editForm.fragranceBase} onChange={(e) => setEditField("fragranceBase", e.target.value)} />
                            <input className={inputCls} placeholder="Шлейф / стойкость" value={editForm.fragranceSillage} onChange={(e) => setEditField("fragranceSillage", e.target.value)} />
                            <input className={inputCls} placeholder="Когда носить" value={editForm.fragranceWearTime} onChange={(e) => setEditField("fragranceWearTime", e.target.value)} />
                            <input className={inputCls} placeholder="Сезон" value={editForm.fragranceSeason} onChange={(e) => setEditField("fragranceSeason", e.target.value)} />
                          </div>
                        </div>
                      )}

                      {/* Кастомные характеристики */}
                      <div className="sm:col-span-2 mt-1">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold text-black/60">Дополнительные характеристики</span>
                          <button type="button" onClick={() => setEditCustomFeatures(p => [...p, { label: "", value: "" }])}
                            className="flex items-center gap-1 rounded-full bg-black text-white text-xs px-3 py-1 font-semibold hover:bg-black/80 transition">
                            + Добавить строку
                          </button>
                        </div>
                        <div className="space-y-2">
                          {editCustomFeatures.map((f, i) => (
                            <div key={i} className="flex gap-2 items-center">
                              <input className={inputCls + " flex-1"} placeholder="Название (напр. Внутренняя отделка)" value={f.label}
                                onChange={(e) => setEditCustomFeatures(p => p.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
                              <input className={inputCls + " flex-[2]"} placeholder="Значение (напр. плотная подкладка из текстиля)" value={f.value}
                                onChange={(e) => setEditCustomFeatures(p => p.map((x, j) => j === i ? { ...x, value: e.target.value } : x))} />
                              <button type="button" onClick={() => setEditCustomFeatures(p => p.filter((_, j) => j !== i))}
                                className="shrink-0 w-7 h-7 rounded-full bg-red-50 text-red-500 hover:bg-red-100 flex items-center justify-center font-bold text-sm transition">
                                ✕
                              </button>
                            </div>
                          ))}
                          {editCustomFeatures.length === 0 && (
                            <p className="text-xs text-black/30 italic">Нажмите «+ Добавить строку» чтобы добавить свои характеристики</p>
                          )}
                        </div>
                      </div>

                      <div className="sm:col-span-2 mt-2">
                        <div className="text-xs font-semibold text-black/70 mb-2">Габариты (см)</div>
                      </div>
                      <div className="sm:col-span-2 grid gap-3 sm:grid-cols-3">
                        <input className={inputCls} placeholder="Высота" value={editForm.heightCm} onChange={(e) => setEditField("heightCm", e.target.value)} />
                        <input className={inputCls} placeholder="Ширина" value={editForm.widthCm} onChange={(e) => setEditField("widthCm", e.target.value)} />
                        <input className={inputCls} placeholder="Глубина" value={editForm.depthCm} onChange={(e) => setEditField("depthCm", e.target.value)} />
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-3">
                      <button onClick={saveEdit} disabled={savingEdit} className={btnPrimary}>
                        {savingEdit ? "Сохранение..." : "Сохранить"}
                      </button>
                      <button onClick={cancelEdit} className={btnSecondary}>Отмена</button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
