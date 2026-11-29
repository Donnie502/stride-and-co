
const {
  sequelize,
  Product,
  ProductVariant,
  Inventory
} = require('../models/sql');

const catalog = [
  {
    name: 'Stride Runner Classic',
    category_id: 1,
    price: '899.00',
    sku: 'DEMO-RUN-CLASSIC-26',
    color: 'Negro'
  },
  {
    name: 'Stride Runner Air',
    category_id: 1,
    price: '1299.00',
    sku: 'DEMO-RUN-AIR-26',
    color: 'Blanco'
  },
  {
    name: 'Stride Runner Pro',
    category_id: 1,
    price: '1699.00',
    sku: 'DEMO-RUN-PRO-26',
    color: 'Azul'
  },
  {
    name: 'Stride Runner Flex',
    category_id: 1,
    price: '1099.00',
    sku: 'DEMO-RUN-FLEX-26',
    color: 'Gris'
  },
  {
    name: 'Stride Runner Elite',
    category_id: 1,
    price: '1899.00',
    sku: 'DEMO-RUN-ELITE-26',
    color: 'Negro'
  },
  {
    name: 'Stride Runner Motion',
    category_id: 1,
    price: '1499.00',
    sku: 'DEMO-RUN-MOTION-26',
    color: 'Verde'
  },
  {
    name: 'Stride Urban Classic',
    category_id: 2,
    price: '799.00',
    sku: 'DEMO-URB-CLASSIC-27',
    color: 'Blanco'
  },
  {
    name: 'Stride Urban Street',
    category_id: 2,
    price: '1199.00',
    sku: 'DEMO-URB-STREET-27',
    color: 'Negro'
  },
  {
    name: 'Stride Urban High',
    category_id: 2,
    price: '1399.00',
    sku: 'DEMO-URB-HIGH-27',
    color: 'Gris'
  },
  {
    name: 'Stride Urban Low',
    category_id: 2,
    price: '999.00',
    sku: 'DEMO-URB-LOW-27',
    color: 'Blanco'
  },
  {
    name: 'Stride Urban Comfort',
    category_id: 2,
    price: '1099.00',
    sku: 'DEMO-URB-COMFORT-27',
    color: 'Azul'
  },
  {
    name: 'Stride Urban Retro',
    category_id: 2,
    price: '1599.00',
    sku: 'DEMO-URB-RETRO-27',
    color: 'Beige'
  }
];

async function seedCatalog() {
  await sequelize.transaction(async transaction => {
    for (const entry of catalog) {
      const [product] = await Product.findOrCreate({
        where: {
          name: entry.name,
          brand: 'Stride Demo'
        },
        defaults: {
          category_id: entry.category_id,
          price: entry.price,
          description: 'Producto de demostración',
          active: true
        },
        transaction
      });

      const [variant] = await ProductVariant.findOrCreate({
        where: {
          sku: entry.sku
        },
        defaults: {
          product_id: product.id,
          size: entry.category_id === 1 ? '26 MX' : '27 MX',
          color: entry.color,
          active: true
        },
        transaction
      });

      if (variant.product_id !== product.id) {
        throw new Error(
          `El SKU ${entry.sku} pertenece a otro producto`
        );
      }

      await Inventory.findOrCreate({
        where: {
          variant_id: variant.id
        },
        defaults: {
          stock: 20,
          reserved: 0
        },
        transaction
      });
    }
  });

  console.log('Catálogo de demostración disponible.');
}

module.exports = { seedCatalog };
