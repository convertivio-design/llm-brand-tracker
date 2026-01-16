import { URL } from 'url';
import axios from "axios";
import * as cheerio from "cheerio";

export interface ScrapedContent {
  title: string;
  description: string;
  features: string[];
  services: string[];
}

export async function scrapeBrandWebsite(brandUrl: string): Promise<ScrapedContent> {
  try {
    if (!brandUrl || brandUrl === 'https://example.com') {
      throw new Error("A valid brand URL is required for website analysis");
    }
    
    // Extract brand name from URL
    const domain = extractDomainFromUrl(brandUrl);
    const brandName = domain.split('.')[0].replace(/[^a-zA-Z]/g, '');
    
    // Fetch and parse the actual website content
    const websiteText = await fetchWebsiteText(brandUrl);
    
    if (!websiteText || websiteText.trim().length < 50) {
      throw new Error(`Unable to fetch content from ${brandUrl}. Please ensure the URL is accessible.`);
    }
    
    // Extract meaningful content from the scraped text
    const features = extractFeaturesFromText(websiteText);
    const services = extractServicesFromText(websiteText);
    
    // Extract title and description from the text
    const lines = websiteText.split(/[.!?]+/).filter(line => line.trim().length > 10);
    const title = `${brandName} - Brand Analysis`;
    const description = lines.slice(0, 2).join('. ').trim() || `${brandName} provides various products and services.`;
    
    return {
      title,
      description: description.substring(0, 500), // Limit description length
      features: features.length > 0 ? features : [`${brandName} Solutions`],
      services: services.length > 0 ? services : [`${brandName} Services`]
    };
  } catch (error) {
    console.error("Error analyzing brand website:", error);
    throw new Error("Failed to analyze brand website: " + (error as Error).message);
  }
}

function extractFeaturesFromText(text: string): string[] {
  const features: string[] = [];
  const lowerText = text.toLowerCase();
  
  // Common feature-related keywords
  const featurePatterns = [
    /(?:features?|capabilities?|benefits?|advantages?)[:\s]+([^.]+)/gi,
    /(?:we offer|we provide|includes?|provides?)[:\s]+([^.]+)/gi
  ];
  
  for (const pattern of featurePatterns) {
    const matches = text.matchAll(pattern);
    for (const match of matches) {
      if (match[1] && match[1].trim().length > 5 && match[1].trim().length < 100) {
        features.push(match[1].trim());
      }
    }
  }
  
  // Extract capitalized phrases as potential features
  const capitalizedPhrases = text.match(/[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+/g) || [];
  for (const phrase of capitalizedPhrases.slice(0, 10)) {
    if (phrase.length > 5 && phrase.length < 50 && !features.includes(phrase)) {
      features.push(phrase);
    }
  }
  
  return features.slice(0, 8); // Limit to 8 features
}

function extractServicesFromText(text: string): string[] {
  const services: string[] = [];
  
  // Common service-related keywords
  const servicePatterns = [
    /(?:services?|solutions?|products?)[:\s]+([^.]+)/gi,
    /(?:platform|tools?|api|integration)[s]?[:\s]+([^.]+)/gi
  ];
  
  for (const pattern of servicePatterns) {
    const matches = text.matchAll(pattern);
    for (const match of matches) {
      if (match[1] && match[1].trim().length > 5 && match[1].trim().length < 100) {
        services.push(match[1].trim());
      }
    }
  }
  
  return services.slice(0, 7); // Limit to 7 services
}

export async function generateTopicsFromContent(content: ScrapedContent): Promise<Array<{ name: string; description: string }>> {
  const topics: Array<{ name: string; description: string }> = [];
  
  // Generate topics based on actual content features and services
  if (content.features && content.features.length > 0) {
    // Create topics from features
    for (const feature of content.features.slice(0, 3)) {
      topics.push({
        name: feature,
        description: `Analysis of ${feature.toLowerCase()} capabilities and how it compares to competitors`
      });
    }
  }
  
  if (content.services && content.services.length > 0) {
    // Create topics from services  
    for (const service of content.services.slice(0, 3)) {
      topics.push({
        name: service,
        description: `Evaluation of ${service.toLowerCase()} offerings and market alternatives`
      });
    }
  }
  
  // Add general topics based on the brand description if we have few topics
  if (topics.length < 5) {
    const generalTopics = [
      {
        name: "Pricing & Value",
        description: `Comparison of ${content.title || 'the brand'}'s pricing and value proposition`
      },
      {
        name: "Customer Experience",
        description: "Assessment of user experience, support, and customer satisfaction"
      },
      {
        name: "Market Alternatives",
        description: "Analysis of competitive alternatives and market positioning"
      }
    ];
    
    for (const topic of generalTopics) {
      if (topics.length >= 7) break;
      if (!topics.find(t => t.name === topic.name)) {
        topics.push(topic);
      }
    }
  }
  
  // Ensure we have at least some topics
  if (topics.length === 0) {
    topics.push({
      name: "Product Overview",
      description: `Comprehensive analysis of ${content.title || 'the brand'} and its offerings`
    });
  }
  
  return topics.slice(0, 7); // Limit to 7 topics
}

export async function fetchWebsiteText(url: string): Promise<string> {
  try {
    // Ensure the URL starts with http:// or https://
    if (!/^https?:\/\//i.test(url)) {
      url = 'https://' + url;
    }
    const { data: html } = await axios.get(url, { timeout: 10000 });
    const $ = cheerio.load(html);
    // Try to get the main content, fallback to body text
    let mainText = $("main").text() || $("body").text();
    // Clean up whitespace
    mainText = mainText.replace(/\s+/g, " ").trim();
    // Limit to first 2000 characters to avoid token overload
    return mainText.slice(0, 2000);
  } catch (error) {
    console.error("Error fetching website:", error);
    return "";
  }
}

export function extractDomainFromUrl(url: string): string {
  try {
    const parsedUrl = new URL(url);
    return parsedUrl.hostname;
  } catch (error) {
    // If URL parsing fails, try to extract domain from text
    const domainMatch = url.match(/(?:https?:\/\/)?(?:www\.)?([^\/\s]+)/);
    return domainMatch ? domainMatch[1] : url;
  }
}

export function extractUrlsFromText(text: string): string[] {
  // Comprehensive URL regex patterns to capture ALL URLs
  const urlPatterns = [
    // Full URLs with protocols (most comprehensive)
    /https?:\/\/[^\s<>"{}|\\^`[\]]+/g,
    // URLs without protocol but with www
    /www\.[^\s<>"{}|\\^`[\]]+/g,
    // Any domain with path (very broad pattern)
    /(?:^|\s)([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}(?:\/[^\s]*)?/g,
    // IP addresses with paths
    /\b(?:[0-9]{1,3}\.){3}[0-9]{1,3}(?:\/[^\s]*)?/g,
    // Localhost patterns
    /localhost(?::[0-9]+)?(?:\/[^\s]*)?/g
  ];
  
  const allUrls: string[] = [];
  
  urlPatterns.forEach(pattern => {
    const matches = text.match(pattern) || [];
    allUrls.push(...matches);
  });
  
  // Clean and normalize URLs
  const cleanedUrls = allUrls
    .map(url => {
      let cleanUrl = url.trim();
      // Add protocol if missing
      if (!cleanUrl.startsWith('http')) {
        cleanUrl = 'https://' + cleanUrl;
      }
      // Remove trailing punctuation and whitespace
      cleanUrl = cleanUrl.replace(/[.,;!?]+$/, '').trim();
      return cleanUrl;
    })
    .filter(url => {
      // Only filter out obviously invalid URLs, keep everything else
      try {
        const urlObj = new URL(url);
        // Only skip if it's clearly a placeholder or invalid
        if (urlObj.hostname === 'example.com' || 
            urlObj.hostname === 'localhost' ||
            urlObj.hostname.length < 3) {
          return false;
        }
        return true;
      } catch {
        return false;
      }
    });
  
  return Array.from(new Set(cleanedUrls)); // Remove duplicates
}
